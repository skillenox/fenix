const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('./db.cjs');

function authRoutes(app) {
  // ── cuenta única de pako.lol: Críptico es la principal (entra con Google) ──
  // El navegador pide un pase a criptico.pako.lol/api/pase-pako y aquí se canjea; la cuenta local queda unida a ella.
  const pakoColumna = () => {
    const cols = db.getDb().prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    if (!cols.includes('pako_sub')) db.getDb().exec('ALTER TABLE users ADD COLUMN pako_sub TEXT');
  };
  const canjearPase = async (pase) => {
    const r = await fetch('https://criptico.pako.lol/api/pase-pako/canjear', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-criptico': '1' }, body: JSON.stringify({ pase }),
    });
    if (!r.ok) throw new Error('pase');
    return r.json();
  };
  // huella de la cuenta: la misma que calcula Críptico, para saber si esta sesión es la de la cuenta de pako.lol
  // el nombre y el correo de la cuenta de pako.lol mandan también aquí
  const sincronizarPako = (q, id, d) => {
    if (d.nombre) q.prepare('UPDATE users SET name = ? WHERE id = ?').run(String(d.nombre).slice(0, 40), id);
    const email = String(d.email || '').toLowerCase();
    if (email && !q.prepare('SELECT 1 FROM users WHERE email = ? AND id <> ?').get(email, id)) q.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, id);
  };
  const refPako = (sub) => crypto.createHash('sha256').update('pako:' + sub).digest('hex').slice(0, 16);
  // lo que el perfil de pako.lol muestra de esta app; el pase de Críptico dice de quién es
  const progresoPako = (q, u) => {
    const pets = q.prepare('SELECT name FROM pets WHERE user_id = ?').all(u.id).map((p) => p.name);
    const cuidados = q.prepare('SELECT COUNT(*) n FROM care_events WHERE pet_id IN (SELECT id FROM pets WHERE user_id = ?)').get(u.id).n;
    return { nombre: u.name, datos: [[pets.length === 1 ? 'Mascota' : 'Mascotas', pets.join(', ') || 'Ninguna'], ['Cuidados', String(cuidados)]] };
  };
  app.get('/auth/pako/progreso', async (req, res) => {
    res.set({ 'Access-Control-Allow-Origin': 'https://pako.lol', 'Cache-Control': 'no-store' });
    let d;
    try { d = await canjearPase(String(req.query.pase || '').slice(0, 100)); } catch { return res.status(401).json({ error: 'Pase inválido' }); }
    pakoColumna();
    const q = db.getDb();
    const u = q.prepare('SELECT * FROM users WHERE pako_sub = ?').get(d.sub);
    res.json(u ? { cuenta: true, ...progresoPako(q, u) } : { cuenta: false });
  });
  // el perfil de pako.lol cierra la sesión en todas las apps a la vez
  app.post('/auth/pako/salir', (req, res) => {
    if (req.headers['x-session-id']) db.deleteSession(req.headers['x-session-id']);
    res.json({ ok: true });
  });
  app.get('/auth/pako/estado', (req, res) => {
    pakoColumna();
    const u = (() => { const s = req.headers['x-session-id'] && db.getSession(req.headers['x-session-id']); return s ? db.getDb().prepare('SELECT * FROM users WHERE id = ?').get(s.user_id) : null; })();
    res.json({ cuenta: !!u, unida: !!(u && u.pako_sub), ref: u && u.pako_sub ? refPako(u.pako_sub) : null, nombre: u ? u.name : null, email: u ? u.email : null });
  });
  app.post('/auth/pako/entrar', async (req, res) => {
    let d;
    try { d = await canjearPase(String((req.body || {}).pase || '')); } catch { return res.status(401).json({ error: 'No se pudo confirmar tu cuenta de Google' }); }
    pakoColumna();
    const q = db.getDb();
    const actual = (() => { const s = req.headers['x-session-id'] && db.getSession(req.headers['x-session-id']); return s ? db.getDb().prepare('SELECT * FROM users WHERE id = ?').get(s.user_id) : null; })();
    let u = q.prepare('SELECT * FROM users WHERE pako_sub = ?').get(d.sub);
    if (actual && !actual.pako_sub) {                                                   // la cuenta con la que entraste aquí se une, con todo lo suyo
      if (u) q.prepare('UPDATE users SET pako_sub = NULL WHERE id = ?').run(u.id);      // y suelta la que Google tuviera
      u = actual;
    }
    if (!u && d.email) u = q.prepare('SELECT * FROM users WHERE email = ? AND pako_sub IS NULL').get(String(d.email).toLowerCase());
    if (!u) {
      const id = crypto.randomUUID();
      db.createUser(id, String(d.email || id + '@pako.lol').toLowerCase(), 'pako$', d.nombre || 'Pako');
      u = { id };
    }
    q.prepare('UPDATE users SET pako_sub = ? WHERE id = ?').run(d.sub, u.id);
    sincronizarPako(q, u.id, d);
    const session = db.createSession(u.id);
    res.json({ token: session.id });
  });

  app.get('/auth/captcha', (req, res) => {
    try {
      const captcha = db.createCaptcha();
      res.json({ data: captcha, error: null });
    } catch (err) {
      console.error('Captcha error:', err);
      res.status(500).json({ error: 'Error al generar captcha' });
    }
  });

  app.post('/auth/register', async (req, res) => {
    try {
      const { email, password, name, captchaId, captchaAnswer } = req.body;
      if (!email || !password || !name) {
        return res.status(400).json({ error: 'Email, contraseña y nombre requeridos' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
      }
      if (!db.verifyCaptcha(captchaId, captchaAnswer)) {
        return res.status(400).json({ error: 'Verificación incorrecta. Inténtalo de nuevo.' });
      }
      const existing = db.getUserByEmail(email.toLowerCase().trim());
      if (existing) {
        return res.status(409).json({ error: 'Ya existe un usuario con ese email' });
      }
      const id = crypto.randomUUID();
      const passwordHash = await bcrypt.hash(password, 10);
      const user = db.createUser(id, email.toLowerCase().trim(), passwordHash, name.trim());
      const session = db.createSession(id);
      res.json({ data: { user, sessionId: session.id, expiresAt: session.expiresAt }, error: null });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Error al registrar' });
    }
  });

  app.post('/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Email y contraseña requeridos' });
      }
      const user = db.getUserByEmail(email.toLowerCase().trim());
      if (!user) {
        return res.status(401).json({ error: 'Credenciales inválidas' });
      }
      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Credenciales inválidas' });
      }
      const session = db.createSession(user.id);
      let houseConfig = {};
      try { houseConfig = JSON.parse(user.house_config || '{}'); } catch {}
      res.json({
        data: {
          user: { id: user.id, email: user.email, name: user.name, house_config: houseConfig },
          sessionId: session.id,
          expiresAt: session.expiresAt,
        },
        error: null,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Error al iniciar sesión' });
    }
  });

  app.get('/auth/session', (req, res) => {
    const sessionId = req.headers['x-session-id'];
    if (!sessionId) return res.status(401).json({ error: 'No autenticado' });
    const session = db.getSession(sessionId);
    if (!session) return res.status(401).json({ error: 'Sesión expirada o inválida' });
    const user = db.getUserById(session.user_id);
    if (!user) return res.status(401).json({ error: 'Usuario no encontrado' });
    let houseConfig = {};
    try { houseConfig = JSON.parse(user.house_config || '{}'); } catch {}
    res.json({
      data: {
        user: { id: user.id, email: user.email, name: user.name, house_config: houseConfig },
        sessionId: session.id,
        expiresAt: session.expires_at,
      },
      error: null,
    });
  });

  app.post('/auth/logout', (req, res) => {
    const sessionId = req.headers['x-session-id'];
    if (sessionId) db.deleteSession(sessionId);
    res.json({ data: { success: true }, error: null });
  });
}

function authMiddleware(req, res, next) {
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) return res.status(401).json({ error: 'No autenticado' });
  const session = db.getSession(sessionId);
  if (!session) return res.status(401).json({ error: 'Sesión expirada o inválida' });
  req.userId = session.user_id;
  next();
}

module.exports = { authRoutes, authMiddleware };
