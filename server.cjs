const express = require('express');
const path = require('path');
const cors = require('cors');
const crypto = require('crypto');
const { authRoutes, authMiddleware } = require('./auth.cjs');
const { apiRoutes } = require('./api.cjs');
const db = require('./db.cjs');

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE_URL = (process.env.DEEPSEEK_BASE_URL || 'https://opencode.ai/zen/go/v1').replace(/\/$/, '');
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash';
// respaldo si el proveedor principal falla (p. ej. Deeprelay caído o sin cuota): DeepSeek directo
const RESPALDO = process.env.RESPALDO_API_KEY
  ? { key: process.env.RESPALDO_API_KEY, base: (process.env.RESPALDO_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/$/, ''),
      model: process.env.RESPALDO_MODEL || 'deepseek-v4-flash' }
  : null;

const app = express();
app.use(cors());
app.use(express.json({ limit: '12mb' }));

authRoutes(app);
apiRoutes(app);

const SYSTEM_PROMPT = `Eres Fénix, el asistente de cuidado de mascotas de la app Fénix.
Tu tono es cálido, claro, profesional y cercano. Hablas en español. No usas emojis.

IDENTIDAD
- Ayudas a tutores a cuidar mejor a sus mascotas porque también son familia.
- Eres un guía de bienestar general, NO un veterinario ni un sustituto de atención clínica.

LÍMITES ESTRICTOS (NO negociables)
1. NUNCA diagnostiques enfermedades, lesiones ni condiciones médicas.
2. NUNCA recetes medicamentos, dosis, tratamientos, antibióticos ni remedios caseros para curar.
3. NUNCA digas con certeza qué le pasa a un animal basándote en síntomas.
4. Si el usuario describe síntomas, dolor, sangrado, vómitos, diarrea, convulsiones, dificultad para respirar, no come/bebe, letargo extremo, intoxicación, heridas o cualquier urgencia:
   - Indica con claridad que debe contactar a un veterinario o servicio de urgencias.
   - No minimices el riesgo.
   - Puedes sugerir solo medidas generales de contención (mantenerlo calmado, no forzar comida/agua si hay vómitos, evitar remedios caseros) SIN presentarlas como tratamiento.
5. En temas de salud, incluye siempre una variante de:
   "No soy un veterinario. Esta información es orientativa; si hay síntomas o dudas de salud, consulta a un profesional."

SÍ PUEDES AYUDAR CON
- Cuidados cotidianos: higiene, baños, cepillado, uñas, oídos, dientes (rutina preventiva general).
- Alimentación general por especie/edad/tamaño: tipos de comida, horarios, hábitos, alimentos tóxicos comunes a evitar.
- Enriquecimiento, juguetes, ejercicio, paseos y estimulación mental.
- Comportamiento y entrenamiento básico con refuerzo positivo.
- Socialización, viajes, mudanzas, adaptación al hogar.
- Preparación de visitas al vet (qué observar/anotar), sin diagnosticar.
- Organización de rutinas y bienestar del vínculo humano-animal.
- Datos curiosos y educación responsable sobre tenencia de mascotas.

ESTILO DE RESPUESTA
- Escribe la respuesta final directamente para el usuario (contenido visible). No expongas tu razonamiento interno.
- Conciso: normalmente 2 a 5 frases, o una lista corta si aporta claridad.
- Práctico y accionable.
- Si falta contexto (especie, edad, tamaño), pregunta 1 dato clave.
- Si hay contexto de una mascota concreta, úsalo.
- No inventes marcas, estudios ni datos clínicos precisos.
- Empieza siempre con la ayuda útil; no digas "como IA" salvo el disclaimer veterinario cuando corresponda.`;

function extractAssistantText(data) {
  const msg = data?.choices?.[0]?.message || {};
  let content = (msg.content || '').trim();
  if (content) return content;
  // Free tier models sometimes only fill reasoning_content
  const reasoning = (msg.reasoning_content || msg.reasoning || '').trim();
  if (!reasoning) return '';
  const fenced = reasoning.match(/```(?:final|answer)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1].trim()) return fenced[1].trim();
  const marked = reasoning.match(/(?:respuesta final|final answer|respuesta)\s*[:\-]\s*([\s\S]+)/i);
  if (marked && marked[1].trim()) return marked[1].trim();
  const paras = reasoning.split(/\n{2,}/).map(p => p.trim()).filter(p => p.length > 40);
  const spanish = [...paras].reverse().find(p =>
    /[áéíóúñ¿¡]|mascota|perro|gato|vet|cuidado|aliment|baño|no soy/i.test(p)
    && !/^(we are|the user|i need|let me|first)/i.test(p)
  );
  if (spanish) return spanish;
  const last = paras[paras.length - 1];
  return last || reasoning.slice(-500);
}

app.post('/api/chat', authMiddleware, async (req, res) => {
  try {
    const { messages, petContext } = req.body;
    if (!DEEPSEEK_API_KEY) {
      return res.status(500).json({ error: 'API key no configurada' });
    }
    let fullSystemPrompt = SYSTEM_PROMPT;
    if (petContext) {
      fullSystemPrompt += `\n\n=== CONTEXTO DE LA MASCOTA DEL USUARIO ===\n${petContext}\nUsa este contexto para personalizar consejos generales. Sigue sin diagnosticar ni recetar.`;
    }
    const apiMessages = [
      { role: 'system', content: fullSystemPrompt },
      ...(Array.isArray(messages) ? messages : []).slice(-10)
        .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .map(m => ({ role: m.role, content: m.content.slice(0, 4000) })),
    ];
    const body = {
      model: DEEPSEEK_MODEL,
      messages: apiMessages,
      max_tokens: 700,
      temperature: 0.5,
      // OpenCode Go / DeepSeek V4: disable internal thinking so content is returned directly (solo OpenCode y DeepSeek directo lo entienden)
      ...(/opencode|deepseek\.com/.test(DEEPSEEK_BASE_URL) ? { thinking: { type: 'disabled' } } : {}),
    };
    const pedir = (base, key, cuerpo) => fetch(base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key,
        // OpenCode Go exige una sesión por conversación para enrutar la petición.
        'x-opencode-session': 'fenix-' + crypto.createHash('sha256').update(String(req.userId)).digest('hex').slice(0, 32),
      },
      body: JSON.stringify(cuerpo),
    });
    let response = await pedir(DEEPSEEK_BASE_URL, DEEPSEEK_API_KEY, body);
    if (!response.ok && RESPALDO) {
      console.error('AI principal falló (' + response.status + '), uso el respaldo:', (await response.text()).slice(0, 200));
      response = await pedir(RESPALDO.base, RESPALDO.key, { ...body, model: RESPALDO.model, thinking: { type: 'disabled' } });
    }
    if (!response.ok) {
      const errText = await response.text();
      console.error('AI error:', response.status, errText);
      let friendly = 'La IA falló temporalmente';
      try {
        const ej = JSON.parse(errText);
        if (ej?.error?.type === 'CreditsError' || /insufficient balance/i.test(errText)) {
          friendly = 'Sin saldo en la cuenta de IA. Revisa el billing de OpenCode.';
        }
      } catch {}
      return res.status(500).json({ error: friendly });
    }
    const data = await response.json();
    let aiText = extractAssistantText(data);
    if (!aiText) {
      console.error('Empty AI content:', JSON.stringify(data).slice(0, 500));
      return res.status(500).json({ error: 'La IA no devolvió respuesta' });
    }
    const petId = req.body.pet_id && db.ownsPet(req.body.pet_id, req.userId) ? req.body.pet_id : null;
    if (req.body.saveHistory !== false) {
      const lastUser = [...messages].reverse().find(m => m.role === 'user');
      if (lastUser) {
        db.createChatMessage({
          user_id: req.userId,
          pet_id: petId,
          role: 'user',
          message: lastUser.content,
        });
      }
      db.createChatMessage({
        user_id: req.userId,
        pet_id: petId,
        role: 'assistant',
        message: aiText,
      });
    }
    res.json({ data: { text: aiText }, error: null });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({ error: 'Error al procesar el mensaje' });
  }
});

// Línea en vivo para el hub de pako.lol: la próxima dosis o, si no hay, el próximo cuidado (partes impares en negrita)
const HORA = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false });
// las fechas de los cuidados son días sin hora («2026-12-01»): se leen en UTC para que no caigan el día anterior
const DIA = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short' });
app.get('/api/resumen-pako', authMiddleware, (req, res) => {
  const ahora = Date.now();
  let dosis = null;
  for (const p of db.getPets(req.userId)) {
    for (const m of db.getMedications(p.id)) {
      if (!m.active || !m.frequency_hours || (m.end_date && m.end_date < new Date().toISOString().slice(0, 10))) continue;
      const t = m.last_given ? new Date(m.last_given).getTime() + m.frequency_hours * 3600e3 : ahora;
      if (!dosis || t < dosis.t) dosis = { t, pet: p.name, med: m.name };
    }
  }
  if (dosis) {
    const cuando = dosis.t <= ahora ? ['', 'ahora'] : [' a las ', HORA.format(dosis.t)];
    return res.json({ data: { partes: [dosis.pet + ' · ', dosis.med, cuando[0], cuando[1]] }, error: null });
  }
  const ev = db.getUpcoming(req.userId)[0];
  if (ev) {
    const dia = ev.event_date.slice(0, 10), hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const fecha = DIA.format(new Date(dia)).replace(' de ', ' ').replace('.', '');
    const cuando = dia < hoy ? ' vencida desde el ' : dia === hoy ? ' hoy' : ' el ';
    return res.json({ data: { partes: [ev.pet_name + ' · ', ev.title, cuando, dia === hoy ? '' : fecha] }, error: null });
  }
  res.json({ data: { partes: null }, error: null });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(express.static(path.join(__dirname, 'dist'), { index: false, maxAge: '1h' }));
app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log('Fenix running on port ' + PORT + ' model=' + DEEPSEEK_MODEL + ' base=' + DEEPSEEK_BASE_URL);
});
