import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Doc, type Pet } from '../lib/api';
import { dayKey, longDate } from '../lib/dates';
import { DOC_CATEGORIES, docCategory } from '../lib/pets';
import { Icon } from '../ui/Icon';
import { tagStyle } from '../ui/Tag';
import { Button, Empty, Field, IconButton, Section, Sheet, useAction, useToast } from '../ui/kit';

const MAX = 8 * 1024 * 1024;

function size(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('No se pudo leer el archivo'));
    r.readAsDataURL(file);
  });
}

export function DocsScreen({ pet }: { pet: Pet }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ file: File | null; title: string; category: string; doc_date: string; notes: string } | null>(null);
  const [filter, setFilter] = useState('all');
  const [viewing, setViewing] = useState<{ doc: Doc; url: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { run, busy } = useAction();
  const toast = useToast();

  const load = useCallback(async () => {
    try { setDocs(await api.docs(pet.id)); setError(null); } catch (e: any) { setError(e.message); }
  }, [pet.id]);

  useEffect(() => { setDocs(null); load(); }, [load]);
  useEffect(() => () => { if (viewing) URL.revokeObjectURL(viewing.url); }, [viewing]);

  const shown = useMemo(() => (docs || []).filter(d => filter === 'all' || d.category === filter), [docs, filter]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const d of docs || []) c[d.category] = (c[d.category] || 0) + 1;
    return c;
  }, [docs]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX) { toast('El archivo supera 8 MB. Prueba con una foto más liviana o un PDF comprimido.', 'error'); return; }
    setForm({ file, title: file.name.replace(/\.[^.]+$/, ''), category: 'report', doc_date: dayKey(), notes: '' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form?.file) return;
    const f = form.file;
    const ok = await run(async () => {
      const data = await readBase64(f);
      await api.uploadDoc(pet.id, {
        data, filename: f.name, mime: f.type || 'application/octet-stream',
        title: form.title.trim() || f.name, category: form.category, doc_date: form.doc_date || null, notes: form.notes || null,
      });
      await load();
    }, 'Documento guardado');
    if (ok) setForm(null);
  };

  const open = (doc: Doc) => run(async () => {
    const blob = await api.docBlob(doc.id);
    setViewing({ doc, url: URL.createObjectURL(blob) });
  });

  const remove = (doc: Doc) => {
    if (confirm(`¿Borrar "${doc.title}"? El archivo se elimina de Fénix.`)) {
      run(async () => { await api.deleteDoc(doc.id); setViewing(null); await load(); }, 'Documento borrado');
    }
  };

  return (
    <div className="screen" style={tagStyle(pet)}>
      <div className="screen-head">
        <h1>Documentos de {pet.name}</h1>
        <Button variant="primary" icon="upload" onClick={() => inputRef.current?.click()}>Subir</Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
          hidden
          onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>

      {docs && docs.length > 0 && (
        <div className="chips" role="group" aria-label="Filtrar por tipo">
          <button type="button" className={`chip${filter === 'all' ? ' is-on' : ''}`} onClick={() => setFilter('all')}>Todos <span>{docs.length}</span></button>
          {DOC_CATEGORIES.filter(c => counts[c.id]).map(c => (
            <button key={c.id} type="button" className={`chip${filter === c.id ? ' is-on' : ''}`} onClick={() => setFilter(c.id)}>{c.label} <span>{counts[c.id]}</span></button>
          ))}
        </div>
      )}

      {error ? (
        <Empty icon="alert" title="No pudimos cargar los documentos" action={<Button onClick={load}>Reintentar</Button>}>{error}</Empty>
      ) : !docs ? (
        <div className="loading-block" aria-busy="true"><Icon name="doc" size={27} /></div>
      ) : docs.length === 0 ? (
        <Empty icon="doc" title="Todavía no hay documentos" action={<Button variant="primary" icon="upload" onClick={() => inputRef.current?.click()}>Subir el primero</Button>}>
          Guarda recetas, resultados de laboratorio, el carnet de vacunas o el informe del vet. PDF o foto, hasta 8 MB.
        </Empty>
      ) : (
        <Section title={filter === 'all' ? 'Todos los documentos' : docCategory(filter)} id="docs-list">
          <ul className="doc-list">
            {shown.map(d => (
              <li key={d.id}>
                <button type="button" className="doc" onClick={() => open(d)}>
                  <span className={`doc-badge${d.mime === 'application/pdf' ? ' pdf' : ''}`}>{d.mime === 'application/pdf' ? 'PDF' : 'IMG'}</span>
                  <span className="doc-main">
                    <span className="doc-title">{d.title}</span>
                    <span className="doc-meta">{docCategory(d.category)} · {longDate(d.doc_date || d.created_at.slice(0, 10))} · {size(d.size)}</span>
                    {d.notes && <span className="doc-notes">{d.notes}</span>}
                  </span>
                  <Icon name="next" size={14} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Sheet title="Guardar documento" open={!!form} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="stack">
            <p className="file-pill"><Icon name="doc" size={14} /> {form.file?.name} · {form.file ? size(form.file.size) : ''}</p>
            <Field label="Título">
              <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} maxLength={120} required autoFocus />
            </Field>
            <div className="form-grid">
              <Field label="Tipo">
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                  {DOC_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Fecha del documento">
                <input type="date" value={form.doc_date} onChange={e => setForm({ ...form, doc_date: e.target.value })} max={dayKey()} />
              </Field>
            </div>
            <Field label="Lo que dijo el vet" hint="Indicaciones, diagnóstico que te dieron, próximos pasos">
              <textarea rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} maxLength={1000} />
            </Field>
            <div className="form-actions">
              <span className="grow" />
              <Button onClick={() => setForm(null)}>Cancelar</Button>
              <Button type="submit" variant="primary" busy={busy}>Guardar</Button>
            </div>
          </form>
        )}
      </Sheet>

      <Sheet title={viewing?.doc.title || ''} open={!!viewing} onClose={() => setViewing(null)}
        footer={viewing && (
          <>
            <Button variant="danger" icon="trash" onClick={() => remove(viewing.doc)}>Borrar</Button>
            <span className="grow" />
            <a className="btn btn-plain" href={viewing.url} download={viewing.doc.filename}><span>Descargar</span></a>
            <a className="btn btn-primary" href={viewing.url} target="_blank" rel="noopener"><span>Abrir</span></a>
          </>
        )}
      >
        {viewing && (
          <div className="viewer">
            <p className="muted small">{docCategory(viewing.doc.category)} · {longDate(viewing.doc.doc_date || viewing.doc.created_at.slice(0, 10))}</p>
            {viewing.doc.notes && <p className="viewer-notes">{viewing.doc.notes}</p>}
            {viewing.doc.mime.startsWith('image/') && !viewing.doc.mime.includes('hei')
              ? <img src={viewing.url} alt={viewing.doc.title} />
              : viewing.doc.mime === 'application/pdf'
                ? <iframe src={viewing.url} title={viewing.doc.title} />
                : <p className="muted">Vista previa no disponible. Usa “Descargar”.</p>}
          </div>
        )}
      </Sheet>
    </div>
  );
}
