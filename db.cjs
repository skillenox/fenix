const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'fenix.db');
const DOCS_DIR = path.join(path.dirname(DB_PATH), 'docs');

let db;

function getDb() {
  if (!db) {
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(DOCS_DIR)) fs.mkdirSync(DOCS_DIR, { recursive: true });
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function addColumns(table, defs) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  for (const [name, def] of Object.entries(defs)) {
    if (!cols.includes(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  }
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      house_config TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      species TEXT NOT NULL DEFAULT 'dog',
      breed TEXT,
      birth_date TEXT,
      weight REAL,
      avatar_pixels TEXT,
      color TEXT DEFAULT '#9B6BB7',
      notes TEXT,
      room_slot INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS care_events (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      event_date TEXT NOT NULL,
      next_due_date TEXT,
      recurring_days INTEGER,
      completed INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medications (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      dosage TEXT,
      frequency_hours INTEGER,
      start_date TEXT,
      end_date TEXT,
      notes TEXT,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medication_logs (
      id TEXT PRIMARY KEY,
      medication_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
      given_at TEXT NOT NULL,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feeding_records (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      food_type TEXT,
      brand TEXT,
      amount TEXT,
      frequency_per_day INTEGER,
      time_of_day TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pet_id TEXT REFERENCES pets(id) ON DELETE SET NULL,
      role TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS captchas (
      id TEXT PRIMARY KEY,
      answer TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weights (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      kg REAL NOT NULL,
      measured_on TEXT NOT NULL,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routine_tasks (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'other',
      time_hint TEXT,
      position INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routine_checks (
      task_id TEXT NOT NULL REFERENCES routine_tasks(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      checked_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (task_id, day)
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      doc_date TEXT,
      notes TEXT,
      filename TEXT NOT NULL,
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      stored_name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_pets_user ON pets(user_id);
    CREATE INDEX IF NOT EXISTS idx_care_events_pet ON care_events(pet_id);
    CREATE INDEX IF NOT EXISTS idx_medications_pet ON medications(pet_id);
    CREATE INDEX IF NOT EXISTS idx_med_logs_med ON medication_logs(medication_id);
    CREATE INDEX IF NOT EXISTS idx_chat_history_user ON chat_history(user_id);
    CREATE INDEX IF NOT EXISTS idx_captchas_expires ON captchas(expires_at);
    CREATE INDEX IF NOT EXISTS idx_weights_pet ON weights(pet_id, measured_on);
    CREATE INDEX IF NOT EXISTS idx_routine_pet ON routine_tasks(pet_id);
    CREATE INDEX IF NOT EXISTS idx_documents_pet ON documents(pet_id);
  `);

  addColumns('users', { house_config: "TEXT DEFAULT '{}'" });
  addColumns('pets', {
    room_slot: 'INTEGER DEFAULT 0',
    sex: 'TEXT',
    neutered: 'INTEGER',
    microchip: 'TEXT',
    allergies: 'TEXT',
    conditions: 'TEXT',
    vet_name: 'TEXT',
    vet_phone: 'TEXT',
    tag_color: 'TEXT',
    coat: 'TEXT',
    personality: 'TEXT',
  });
  addColumns('care_events', { completed_at: 'TEXT' });

  // Mascotas creadas antes de la v2 no tenían rutina: se siembra una vez.
  const orphans = db.prepare(`
    SELECT p.id, p.species FROM pets p
    WHERE NOT EXISTS (SELECT 1 FROM routine_tasks t WHERE t.pet_id = p.id)
  `).all();
  for (const p of orphans) seedRoutine(p.id, p.species);
}

const uuid = () => crypto.randomUUID();

// Solo estas columnas se pueden escribir desde la API; nunca se interpolan claves del cliente.
const PET_FIELDS = ['name', 'species', 'breed', 'birth_date', 'weight', 'notes', 'sex', 'neutered', 'microchip',
  'allergies', 'conditions', 'vet_name', 'vet_phone', 'tag_color', 'coat', 'personality', 'room_slot'];
const EVENT_FIELDS = ['type', 'title', 'description', 'event_date', 'recurring_days'];
const MED_FIELDS = ['name', 'dosage', 'frequency_hours', 'start_date', 'end_date', 'notes', 'active'];
const TASK_FIELDS = ['label', 'kind', 'time_hint', 'position', 'active'];
const FEED_FIELDS = ['food_type', 'brand', 'amount', 'frequency_per_day', 'time_of_day', 'notes'];
const DOC_FIELDS = ['title', 'category', 'doc_date', 'notes'];

function pick(data, fields) {
  const out = {};
  for (const f of fields) if (data && Object.prototype.hasOwnProperty.call(data, f)) {
    const v = data[f];
    out[f] = v === '' || v === undefined ? null : v;
  }
  return out;
}

function insert(table, row) {
  const keys = Object.keys(row);
  getDb().prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`)
    .run(...keys.map(k => row[k]));
}

function update(table, id, row) {
  const keys = Object.keys(row);
  if (!keys.length) return;
  getDb().prepare(`UPDATE ${table} SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`)
    .run(...keys.map(k => row[k]), id);
}

// ─── Users ───
function createUser(id, email, passwordHash, name) {
  getDb().prepare('INSERT INTO users (id, email, password_hash, name) VALUES (?, ?, ?, ?)').run(id, email, passwordHash, name);
  return { id, email, name };
}

function getUserByEmail(email) {
  return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email);
}

function getUserById(id) {
  return getDb().prepare('SELECT id, email, name, created_at FROM users WHERE id = ?').get(id);
}

// ─── Sessions ───
function createSession(userId) {
  const id = uuid();
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  getDb().prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(id, userId, expires);
  return { id, userId, expiresAt: expires };
}

function getSession(id) {
  return getDb().prepare('SELECT * FROM sessions WHERE id = ? AND expires_at > ?').get(id, new Date().toISOString());
}

function deleteSession(id) {
  getDb().prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

// ─── Captcha ───
function createCaptcha() {
  getDb().prepare('DELETE FROM captchas WHERE expires_at < ?').run(new Date().toISOString());
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 8) + 1;
  let answer, question;
  if (Math.random() < 0.5) {
    answer = a + b;
    question = `${a} + ${b}`;
  } else {
    const x = Math.max(a, b);
    const y = Math.min(a, b);
    answer = x - y;
    question = `${x} − ${y}`;
  }
  const id = uuid();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  getDb().prepare('INSERT INTO captchas (id, answer, expires_at) VALUES (?, ?, ?)').run(id, String(answer), expires);
  return { id, question };
}

function verifyCaptcha(id, answer) {
  if (!id || answer === undefined || answer === null || answer === '') return false;
  const row = getDb().prepare('SELECT * FROM captchas WHERE id = ? AND expires_at > ?').get(id, new Date().toISOString());
  if (!row) return false;
  getDb().prepare('DELETE FROM captchas WHERE id = ?').run(id);
  return String(row.answer).trim() === String(answer).trim();
}

// ─── Pets ───
const ROUTINE_DEFAULTS = {
  dog: [['Comida de la mañana', 'food', '08:00'], ['Comida de la noche', 'food', '19:00'], ['Agua fresca', 'water', null], ['Paseo', 'walk', null]],
  cat: [['Comida de la mañana', 'food', '08:00'], ['Comida de la noche', 'food', '19:00'], ['Agua fresca', 'water', null], ['Limpiar arenero', 'clean', null]],
  bird: [['Comida y semillas', 'food', '08:00'], ['Agua fresca', 'water', null], ['Limpiar jaula', 'clean', null]],
  rabbit: [['Heno fresco', 'food', '08:00'], ['Verduras', 'food', '18:00'], ['Agua fresca', 'water', null]],
  hamster: [['Comida', 'food', '19:00'], ['Agua fresca', 'water', null]],
  fish: [['Alimentar', 'food', '09:00'], ['Revisar filtro', 'clean', null]],
  bug: [['Comida', 'food', '19:00'], ['Humedad del terrario', 'water', null]],
  reptile: [['Comida', 'food', '09:00'], ['Agua fresca', 'water', null], ['Revisar temperatura', 'other', null]],
  other: [['Comida', 'food', '08:00'], ['Agua fresca', 'water', null]],
};

function seedRoutine(petId, species) {
  const rows = ROUTINE_DEFAULTS[species] || ROUTINE_DEFAULTS.other;
  rows.forEach(([label, kind, time], i) => {
    insert('routine_tasks', { id: uuid(), pet_id: petId, label, kind, time_hint: time, position: i });
  });
}

function getPets(userId) {
  return getDb().prepare('SELECT * FROM pets WHERE user_id = ? ORDER BY room_slot ASC, created_at ASC').all(userId);
}

function getPet(id, userId) {
  return getDb().prepare('SELECT * FROM pets WHERE id = ? AND user_id = ?').get(id, userId);
}

function createPet(userId, data) {
  const id = uuid();
  const count = getDb().prepare('SELECT COUNT(*) as c FROM pets WHERE user_id = ?').get(userId).c;
  const row = pick(data, PET_FIELDS);
  insert('pets', { species: 'dog', ...row, id, user_id: userId, room_slot: count });
  seedRoutine(id, row.species || 'dog');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(data.measured_on || '') ? data.measured_on : new Date().toISOString().slice(0, 10);
  if (row.weight) addWeight(id, { kg: row.weight, measured_on: day });
  return getPet(id, userId);
}

function updatePet(id, userId, data) {
  if (!getPet(id, userId)) return null;
  update('pets', id, pick(data, PET_FIELDS));
  return getPet(id, userId);
}

function deletePet(id, userId) {
  if (!getPet(id, userId)) return;
  const docs = getDb().prepare('SELECT stored_name FROM documents WHERE pet_id = ?').all(id);
  // chat_history.pet_id se creó sin ON DELETE en la v1.
  getDb().prepare('UPDATE chat_history SET pet_id = NULL WHERE pet_id = ?').run(id);
  const res = getDb().prepare('DELETE FROM pets WHERE id = ? AND user_id = ?').run(id, userId);
  if (res.changes) for (const d of docs) fs.rm(path.join(DOCS_DIR, d.stored_name), () => {});
}

// Comprueba que el registro hijo pertenece a una mascota del usuario.
function ownsPet(petId, userId) {
  return !!getDb().prepare('SELECT 1 FROM pets WHERE id = ? AND user_id = ?').get(petId, userId);
}

function ownedRow(table, id, userId) {
  return getDb().prepare(`SELECT t.* FROM ${table} t JOIN pets p ON p.id = t.pet_id WHERE t.id = ? AND p.user_id = ?`).get(id, userId);
}

// ─── Care Events (vacunas, desparasitación, vet, peluquería…) ───
function getCareEvents(petId) {
  return getDb().prepare('SELECT * FROM care_events WHERE pet_id = ? ORDER BY event_date DESC').all(petId);
}

function getUpcoming(userId) {
  return getDb().prepare(`
    SELECT ce.*, p.name as pet_name FROM care_events ce JOIN pets p ON ce.pet_id = p.id
    WHERE p.user_id = ? AND ce.completed = 0 ORDER BY ce.event_date ASC
  `).all(userId);
}

function createCareEvent(petId, data) {
  const id = uuid();
  const row = pick(data, EVENT_FIELDS);
  const done = data.completed ? 1 : 0;
  insert('care_events', { ...row, id, pet_id: petId, completed: done, completed_at: done ? (row.event_date || null) : null });
  if (done && row.recurring_days) scheduleNext(getDb().prepare('SELECT * FROM care_events WHERE id = ?').get(id));
  return getDb().prepare('SELECT * FROM care_events WHERE id = ?').get(id);
}

function scheduleNext(ev) {
  const base = new Date((ev.completed_at || ev.event_date).slice(0, 10) + 'T12:00:00Z');
  base.setUTCDate(base.getUTCDate() + Number(ev.recurring_days));
  const next = base.toISOString().slice(0, 10);
  const id = uuid();
  insert('care_events', {
    id, pet_id: ev.pet_id, type: ev.type, title: ev.title, description: null,
    event_date: next, recurring_days: ev.recurring_days, completed: 0,
  });
  update('care_events', ev.id, { next_due_date: next });
}

function updateCareEvent(id, data) {
  update('care_events', id, pick(data, EVENT_FIELDS));
  return getDb().prepare('SELECT * FROM care_events WHERE id = ?').get(id);
}

function completeCareEvent(id, day) {
  const ev = getDb().prepare('SELECT * FROM care_events WHERE id = ?').get(id);
  if (!ev || ev.completed) return ev;
  update('care_events', id, { completed: 1, completed_at: day });
  const done = getDb().prepare('SELECT * FROM care_events WHERE id = ?').get(id);
  if (done.recurring_days) scheduleNext(done);
  return done;
}

function deleteCareEvent(id) {
  getDb().prepare('DELETE FROM care_events WHERE id = ?').run(id);
}

// ─── Medications ───
function getMedications(petId) {
  return getDb().prepare(`
    SELECT m.*, (SELECT MAX(given_at) FROM medication_logs l WHERE l.medication_id = m.id) as last_given
    FROM medications m WHERE m.pet_id = ? ORDER BY m.active DESC, m.created_at DESC
  `).all(petId);
}

function createMedication(petId, data) {
  const id = uuid();
  insert('medications', { ...pick(data, MED_FIELDS), id, pet_id: petId, active: 1 });
  return getDb().prepare('SELECT * FROM medications WHERE id = ?').get(id);
}

function updateMedication(id, data) {
  update('medications', id, pick(data, MED_FIELDS));
  return getDb().prepare('SELECT * FROM medications WHERE id = ?').get(id);
}

function deleteMedication(id) {
  getDb().prepare('DELETE FROM medications WHERE id = ?').run(id);
}

function createMedicationLog(medicationId, data) {
  const id = uuid();
  insert('medication_logs', { id, medication_id: medicationId, given_at: data.given_at || new Date().toISOString(), notes: data.notes || null });
  return getDb().prepare('SELECT * FROM medication_logs WHERE id = ?').get(id);
}

function getMedicationLogs(medicationId) {
  return getDb().prepare('SELECT * FROM medication_logs WHERE medication_id = ? ORDER BY given_at DESC LIMIT 50').all(medicationId);
}

// ─── Feeding ───
function getFeedingRecords(petId) {
  return getDb().prepare('SELECT * FROM feeding_records WHERE pet_id = ? ORDER BY created_at DESC').all(petId);
}

function createFeedingRecord(petId, data) {
  const id = uuid();
  insert('feeding_records', { ...pick(data, FEED_FIELDS), id, pet_id: petId });
  return getDb().prepare('SELECT * FROM feeding_records WHERE id = ?').get(id);
}

function deleteFeedingRecord(id) {
  getDb().prepare('DELETE FROM feeding_records WHERE id = ?').run(id);
}

// ─── Weights ───
function getWeights(petId) {
  return getDb().prepare('SELECT * FROM weights WHERE pet_id = ? ORDER BY measured_on ASC, created_at ASC').all(petId);
}

function syncPetWeight(petId) {
  const last = getDb().prepare('SELECT kg FROM weights WHERE pet_id = ? ORDER BY measured_on DESC, created_at DESC LIMIT 1').get(petId);
  getDb().prepare('UPDATE pets SET weight = ? WHERE id = ?').run(last ? last.kg : null, petId);
}

function addWeight(petId, data) {
  const id = uuid();
  insert('weights', { id, pet_id: petId, kg: Number(data.kg), measured_on: data.measured_on, note: data.note || null });
  syncPetWeight(petId);
  return getDb().prepare('SELECT * FROM weights WHERE id = ?').get(id);
}

function deleteWeight(id, petId) {
  getDb().prepare('DELETE FROM weights WHERE id = ?').run(id);
  syncPetWeight(petId);
}

// ─── Routine ───
function getRoutine(petId, fromDay) {
  const tasks = getDb().prepare('SELECT * FROM routine_tasks WHERE pet_id = ? AND active = 1 ORDER BY position ASC, created_at ASC').all(petId);
  const checks = getDb().prepare(`
    SELECT c.task_id, c.day FROM routine_checks c JOIN routine_tasks t ON t.id = c.task_id
    WHERE t.pet_id = ? AND c.day >= ?
  `).all(petId, fromDay);
  return { tasks, checks };
}

function createTask(petId, data) {
  const id = uuid();
  const pos = getDb().prepare('SELECT COALESCE(MAX(position), -1) + 1 as p FROM routine_tasks WHERE pet_id = ?').get(petId).p;
  insert('routine_tasks', { kind: 'other', ...pick(data, TASK_FIELDS), id, pet_id: petId, position: pos });
  return getDb().prepare('SELECT * FROM routine_tasks WHERE id = ?').get(id);
}

function updateTask(id, data) {
  update('routine_tasks', id, pick(data, TASK_FIELDS));
  return getDb().prepare('SELECT * FROM routine_tasks WHERE id = ?').get(id);
}

function setCheck(taskId, day, checked) {
  if (checked) getDb().prepare('INSERT OR IGNORE INTO routine_checks (task_id, day) VALUES (?, ?)').run(taskId, day);
  else getDb().prepare('DELETE FROM routine_checks WHERE task_id = ? AND day = ?').run(taskId, day);
}

// ─── Documents ───
function getDocuments(petId) {
  return getDb().prepare('SELECT id, pet_id, title, category, doc_date, notes, filename, mime, size, created_at FROM documents WHERE pet_id = ? ORDER BY COALESCE(doc_date, created_at) DESC').all(petId);
}

function createDocument(petId, data, buffer) {
  const id = uuid();
  const stored = `${id}.bin`;
  fs.writeFileSync(path.join(DOCS_DIR, stored), buffer);
  insert('documents', {
    ...pick(data, DOC_FIELDS), id, pet_id: petId, filename: data.filename, mime: data.mime,
    size: buffer.length, stored_name: stored,
  });
  return getDocuments(petId).find(d => d.id === id);
}

function documentPath(doc) {
  return path.join(DOCS_DIR, doc.stored_name);
}

function updateDocument(id, data) {
  update('documents', id, pick(data, DOC_FIELDS));
}

function deleteDocument(doc) {
  getDb().prepare('DELETE FROM documents WHERE id = ?').run(doc.id);
  fs.rm(documentPath(doc), () => {});
}

// ─── Chat History ───
function getChatHistory(userId, petId = null, limit = 20) {
  if (petId) {
    return getDb().prepare('SELECT * FROM chat_history WHERE user_id = ? AND pet_id = ? ORDER BY created_at DESC LIMIT ?').all(userId, petId, limit);
  }
  return getDb().prepare('SELECT * FROM chat_history WHERE user_id = ? ORDER BY created_at DESC LIMIT ?').all(userId, limit);
}

function createChatMessage(data) {
  const id = uuid();
  getDb().prepare('INSERT INTO chat_history (id, user_id, pet_id, role, message) VALUES (?, ?, ?, ?, ?)').run(id, data.user_id, data.pet_id || null, data.role, data.message);
  return { id, ...data };
}

function clearChatHistory(userId, petId) {
  if (petId) getDb().prepare('DELETE FROM chat_history WHERE user_id = ? AND pet_id = ?').run(userId, petId);
  else getDb().prepare('DELETE FROM chat_history WHERE user_id = ?').run(userId);
}

module.exports = {
  getDb,
  createUser, getUserByEmail, getUserById,
  createSession, getSession, deleteSession,
  createCaptcha, verifyCaptcha,
  getPets, getPet, createPet, updatePet, deletePet, ownsPet, ownedRow,
  getCareEvents, getUpcoming, createCareEvent, updateCareEvent, completeCareEvent, deleteCareEvent,
  getMedications, createMedication, updateMedication, deleteMedication, createMedicationLog, getMedicationLogs,
  getFeedingRecords, createFeedingRecord, deleteFeedingRecord,
  getWeights, addWeight, deleteWeight,
  getRoutine, createTask, updateTask, setCheck,
  getDocuments, createDocument, documentPath, updateDocument, deleteDocument,
  getChatHistory, createChatMessage, clearChatHistory,
};
