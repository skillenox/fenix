const { authMiddleware } = require('./auth.cjs');
const db = require('./db.cjs');

const DOC_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_DOC_BYTES = 8 * 1024 * 1024;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Envuelve un handler: errores → 500 con mensaje legible, sin repetir try/catch.
function route(label, fn) {
  return (req, res) => {
    try {
      const out = fn(req, res);
      if (out !== undefined && !res.headersSent) res.json({ data: out, error: null });
    } catch (err) {
      console.error(label, err);
      if (!res.headersSent) res.status(500).json({ error: 'Algo falló. Inténtalo de nuevo.' });
    }
  };
}

function notFound(res, what = 'Registro') {
  res.status(404).json({ error: `${what} no encontrado` });
}

// Carga la mascota del usuario en req.pet o responde 404.
function withPet(fn) {
  return (req, res) => {
    const pet = db.getPet(req.params.petId, req.userId);
    if (!pet) return notFound(res, 'Mascota');
    req.pet = pet;
    return fn(req, res);
  };
}

// Carga una fila hija (evento, medicina…) solo si es de una mascota del usuario.
function withOwned(table, fn) {
  return (req, res) => {
    const row = db.ownedRow(table, req.params.id, req.userId);
    if (!row) return notFound(res);
    req.row = row;
    return fn(req, res);
  };
}

function apiRoutes(app) {
  const r = (method, path, label, ...handlers) => {
    const fn = handlers.pop();
    app[method](path, authMiddleware, route(label, fn));
  };

  // ─── Mascotas ───
  r('get', '/api/pets', 'GET pets', req => db.getPets(req.userId));

  r('post', '/api/pets', 'POST pet', (req, res) => {
    if (!req.body?.name?.trim()) return res.status(400).json({ error: 'Ponle un nombre a tu mascota' });
    return db.createPet(req.userId, { ...req.body, name: req.body.name.trim() });
  });

  r('put', '/api/pets/:petId', 'PUT pet', withPet(req => db.updatePet(req.pet.id, req.userId, req.body)));

  r('delete', '/api/pets/:petId', 'DELETE pet', withPet(req => {
    db.deletePet(req.pet.id, req.userId);
    return { success: true };
  }));

  // Resumen de todo lo de una mascota para Hoy y la ficha.
  r('get', '/api/pets/:petId/overview', 'GET overview', withPet(req => {
    const from = DAY_RE.test(req.query.from) ? req.query.from : new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    return {
      pet: req.pet,
      events: db.getCareEvents(req.pet.id),
      medications: db.getMedications(req.pet.id),
      weights: db.getWeights(req.pet.id),
      feeding: db.getFeedingRecords(req.pet.id),
      routine: db.getRoutine(req.pet.id, from),
    };
  }));

  r('get', '/api/upcoming', 'GET upcoming', req => db.getUpcoming(req.userId));

  // ─── Eventos de cuidado ───
  r('post', '/api/pets/:petId/events', 'POST event', withPet((req, res) => {
    const b = req.body || {};
    if (!b.title?.trim() || !DAY_RE.test(b.event_date || '')) return res.status(400).json({ error: 'Falta el nombre o la fecha' });
    return db.createCareEvent(req.pet.id, { ...b, title: b.title.trim() });
  }));
  r('put', '/api/events/:id', 'PUT event', withOwned('care_events', req => db.updateCareEvent(req.row.id, req.body)));
  r('post', '/api/events/:id/complete', 'COMPLETE event', withOwned('care_events', req => {
    const day = DAY_RE.test(req.body?.day || '') ? req.body.day : new Date().toISOString().slice(0, 10);
    return db.completeCareEvent(req.row.id, day);
  }));
  r('delete', '/api/events/:id', 'DELETE event', withOwned('care_events', req => {
    db.deleteCareEvent(req.row.id);
    return { success: true };
  }));

  // ─── Medicamentos ───
  r('post', '/api/pets/:petId/medications', 'POST med', withPet((req, res) => {
    if (!req.body?.name?.trim()) return res.status(400).json({ error: 'Escribe el nombre del medicamento' });
    return db.createMedication(req.pet.id, { ...req.body, name: req.body.name.trim() });
  }));
  r('put', '/api/medications/:id', 'PUT med', withOwned('medications', req => db.updateMedication(req.row.id, req.body)));
  r('delete', '/api/medications/:id', 'DELETE med', withOwned('medications', req => {
    db.deleteMedication(req.row.id);
    return { success: true };
  }));
  r('post', '/api/medications/:id/doses', 'POST dose', withOwned('medications', req => db.createMedicationLog(req.row.id, req.body || {})));
  r('get', '/api/medications/:id/doses', 'GET doses', withOwned('medications', req => db.getMedicationLogs(req.row.id)));

  // ─── Alimentación ───
  r('post', '/api/pets/:petId/feeding', 'POST feeding', withPet(req => db.createFeedingRecord(req.pet.id, req.body)));
  r('delete', '/api/feeding/:id', 'DELETE feeding', withOwned('feeding_records', req => {
    db.deleteFeedingRecord(req.row.id);
    return { success: true };
  }));

  // ─── Peso ───
  r('post', '/api/pets/:petId/weights', 'POST weight', withPet((req, res) => {
    const kg = Number(req.body?.kg);
    if (!(kg > 0 && kg < 500) || !DAY_RE.test(req.body?.measured_on || '')) return res.status(400).json({ error: 'Revisa el peso y la fecha' });
    return db.addWeight(req.pet.id, { ...req.body, kg });
  }));
  r('delete', '/api/weights/:id', 'DELETE weight', withOwned('weights', req => {
    db.deleteWeight(req.row.id, req.row.pet_id);
    return { success: true };
  }));

  // ─── Rutina diaria ───
  r('post', '/api/pets/:petId/tasks', 'POST task', withPet((req, res) => {
    if (!req.body?.label?.trim()) return res.status(400).json({ error: 'Escribe la tarea' });
    return db.createTask(req.pet.id, { ...req.body, label: req.body.label.trim() });
  }));
  r('put', '/api/tasks/:id', 'PUT task', withOwned('routine_tasks', req => db.updateTask(req.row.id, req.body)));
  r('post', '/api/tasks/:id/check', 'CHECK task', withOwned('routine_tasks', (req, res) => {
    if (!DAY_RE.test(req.body?.day || '')) return res.status(400).json({ error: 'Fecha inválida' });
    db.setCheck(req.row.id, req.body.day, !!req.body.checked);
    return { success: true };
  }));

  // ─── Documentos ───
  r('get', '/api/pets/:petId/documents', 'GET docs', withPet(req => db.getDocuments(req.pet.id)));

  r('post', '/api/pets/:petId/documents', 'POST doc', withPet((req, res) => {
    const b = req.body || {};
    if (!b.data || !b.filename) return res.status(400).json({ error: 'Falta el archivo' });
    const mime = String(b.mime || '').toLowerCase();
    if (!DOC_MIMES.includes(mime)) return res.status(400).json({ error: 'Solo PDF o imágenes (JPG, PNG, WEBP, HEIC)' });
    const buffer = Buffer.from(String(b.data), 'base64');
    if (!buffer.length || buffer.length > MAX_DOC_BYTES) return res.status(400).json({ error: 'El archivo supera 8 MB' });
    return db.createDocument(req.pet.id, {
      title: (b.title || b.filename).toString().trim().slice(0, 120),
      category: b.category || 'other',
      doc_date: DAY_RE.test(b.doc_date || '') ? b.doc_date : null,
      notes: b.notes || null,
      filename: String(b.filename).slice(0, 200),
      mime,
    }, buffer);
  }));

  app.get('/api/documents/:id/file', authMiddleware, (req, res) => {
    const doc = db.ownedRow('documents', req.params.id, req.userId);
    if (!doc) return notFound(res, 'Documento');
    res.setHeader('Content-Type', doc.mime);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.filename)}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(db.documentPath(doc), err => {
      if (err && !res.headersSent) notFound(res, 'Archivo');
    });
  });

  r('put', '/api/documents/:id', 'PUT doc', withOwned('documents', req => {
    db.updateDocument(req.row.id, req.body);
    return { success: true };
  }));
  r('delete', '/api/documents/:id', 'DELETE doc', withOwned('documents', req => {
    db.deleteDocument(req.row);
    return { success: true };
  }));

  // ─── Chat ───
  r('get', '/api/chat-history', 'GET chat', req => {
    const petId = req.query.pet_id && db.ownsPet(req.query.pet_id, req.userId) ? req.query.pet_id : null;
    const limit = Math.min(parseInt(req.query.limit) || 30, 100);
    return db.getChatHistory(req.userId, petId, limit).reverse().map(m => ({ role: m.role, content: m.message }));
  });
  r('delete', '/api/chat-history', 'DELETE chat', req => {
    const petId = req.query.pet_id && db.ownsPet(req.query.pet_id, req.userId) ? req.query.pet_id : null;
    db.clearChatHistory(req.userId, petId);
    return { success: true };
  });
}

module.exports = { apiRoutes };
