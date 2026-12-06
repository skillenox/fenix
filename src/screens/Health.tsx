import { useMemo, useState } from 'react';
import { api, type CareEvent, type Medication, type Overview, type Pet, type Weight } from '../lib/api';
import { medIsCurrent, nextDose } from '../lib/care';
import { clock, dayKey, kg, longDate, relativeDay, shortDate } from '../lib/dates';
import { EVENT_TYPES, eventType } from '../lib/pets';
import { useApp, useOverview } from '../state';
import { Icon } from '../ui/Icon';
import { PetSprite } from '../ui/PetSprite';
import { tagStyle } from '../ui/Tag';
import { Button, Empty, Field, IconButton, Section, Segmented, Sheet, useAction } from '../ui/kit';

type Tab = 'vacunas' | 'citas' | 'meds' | 'peso' | 'comida';
const PREVENTIVE = ['vaccine', 'deworm'];

export function HealthScreen({ pet }: { pet: Pet }) {
  const { data, error, reload } = useOverview(pet.id);
  const [tab, setTab] = useState<Tab>('vacunas');
  const today = dayKey();

  if (error) return <Empty icon="alert" title="No pudimos cargar la salud" action={<Button onClick={reload}>Reintentar</Button>}>{error}</Empty>;
  if (!data) return <div className="loading-block" aria-busy="true"><PetSprite pet={pet} size={48} idle /></div>;

  const prev = data.events.filter(e => PREVENTIVE.includes(e.type));
  const other = data.events.filter(e => !PREVENTIVE.includes(e.type));
  const overdue = (list: CareEvent[]) => list.filter(e => !e.completed && e.event_date.slice(0, 10) < today).length;

  return (
    <div className="screen" style={tagStyle(pet)}>
      <div className="screen-head">
        <h1>Salud de {pet.name}</h1>
      </div>
      <Segmented<Tab>
        label="Secciones de salud"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'vacunas', label: 'Vacunas', count: overdue(prev) },
          { id: 'citas', label: 'Citas', count: overdue(other) },
          { id: 'meds', label: 'Medicinas' },
          { id: 'peso', label: 'Peso' },
          { id: 'comida', label: 'Comida' },
        ]}
      />
      {tab === 'vacunas' && <EventsPanel data={data} reload={reload} types={PREVENTIVE} list={prev} title="Carnet" />}
      {tab === 'citas' && <EventsPanel data={data} reload={reload} types={EVENT_TYPES.map(t => t.id).filter(t => !PREVENTIVE.includes(t))} list={other} title="Citas y cuidados" />}
      {tab === 'meds' && <MedsPanel data={data} reload={reload} />}
      {tab === 'peso' && <WeightPanel data={data} reload={reload} />}
      {tab === 'comida' && <FoodPanel data={data} reload={reload} />}
      <p className="disclaimer">Fénix organiza la información; las decisiones de salud las toma tu veterinario.</p>
    </div>
  );
}

// ─── Vacunas / citas ───
function EventsPanel({ data, reload, types, list, title }: {
  data: Overview; reload: () => Promise<void>; types: string[]; list: CareEvent[]; title: string;
}) {
  const { refreshPets } = useApp();
  const [form, setForm] = useState<any>(null);
  const { run, busy } = useAction();
  const today = dayKey();
  const pending = list.filter(e => !e.completed).sort((a, b) => a.event_date.localeCompare(b.event_date));
  const history = list.filter(e => e.completed).sort((a, b) => (b.completed_at || b.event_date).localeCompare(a.completed_at || a.event_date));

  const open = (done: boolean) => {
    const t = eventType(types[0]);
    setForm({ type: t.id, title: '', event_date: today, recurring_days: t.every || '', description: '', completed: done ? 1 : 0 });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      await api.addEvent(data.pet.id, {
        ...form,
        title: form.title.trim() || eventType(form.type).label,
        recurring_days: form.recurring_days ? Number(form.recurring_days) : null,
      });
      await reload();
    }, form.completed ? 'Registrado en el historial' : 'Programado');
    if (ok) setForm(null);
  };

  const complete = (ev: CareEvent) => run(async () => { await api.completeEvent(ev.id, today); await reload(); await refreshPets(); },
    ev.recurring_days ? `Hecho. La próxima queda para ${shortDate(addRecurring(today, ev.recurring_days))}` : 'Hecho');
  const remove = (ev: CareEvent) => {
    if (confirm(`¿Borrar "${ev.title}"?`)) run(async () => { await api.deleteEvent(ev.id); await reload(); });
  };

  return (
    <>
      <Section
        title="Pendiente"
        id="ev-pend"
        action={<div className="row-tight"><Button variant="quiet" icon="check" onClick={() => open(true)}>Registrar aplicada</Button><Button variant="primary" icon="plus" onClick={() => open(false)}>Programar</Button></div>}
      >
        {pending.length ? (
          <ul className="agenda">
            {pending.map(ev => {
              const late = ev.event_date.slice(0, 10) < today;
              return (
                <li key={ev.id} className={`agenda-row${late ? ' is-overdue' : ''}`}>
                  <span className="agenda-icon"><Icon name={eventType(ev.type).icon} size={16} /></span>
                  <span className="agenda-main">
                    <span className="agenda-title">{ev.title}</span>
                    <span className="agenda-when">{late ? 'Vencido · ' : ''}{shortDate(ev.event_date)} · {relativeDay(ev.event_date, today)}{ev.recurring_days ? ` · cada ${ev.recurring_days} días` : ''}</span>
                  </span>
                  <IconButton icon="trash" label={`Borrar ${ev.title}`} onClick={() => remove(ev)} />
                  <Button variant={late ? 'plain' : 'quiet'} icon="check" onClick={() => complete(ev)}>Hecho</Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon="syringe" title="Nada programado">
            Programa la próxima {types.includes('vaccine') ? 'vacuna o desparasitación' : 'cita'} y te avisamos cuando se acerque.
          </Empty>
        )}
      </Section>

      <Section title={title} id="ev-hist">
        {history.length ? (
          <table className="table">
            <thead><tr><th>Fecha</th><th>Qué</th><th>Notas</th><th><span className="sr">Acciones</span></th></tr></thead>
            <tbody>
              {history.map(ev => (
                <tr key={ev.id}>
                  <td className="num">{longDate(ev.completed_at || ev.event_date)}</td>
                  <td><span className="cell-icon"><Icon name={eventType(ev.type).icon} size={14} /></span>{ev.title}</td>
                  <td className="muted">{ev.description || '—'}</td>
                  <td className="td-act"><IconButton icon="trash" label={`Borrar ${ev.title}`} onClick={() => remove(ev)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">Aún no hay registros. Usa “Registrar aplicada” para pasar el carnet en papel a Fénix.</p>
        )}
      </Section>

      <Sheet title={form?.completed ? 'Registrar lo que ya se hizo' : 'Programar'} open={!!form} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="stack">
            <div className="form-grid">
              <Field label="Tipo">
                <select value={form.type} onChange={e => { const t = eventType(e.target.value); setForm({ ...form, type: t.id, recurring_days: t.every || '' }); }}>
                  {EVENT_TYPES.filter(t => types.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </Field>
              <Field label={form.completed ? 'Fecha en que se hizo' : 'Fecha'}>
                <input type="date" value={form.event_date} onChange={e => setForm({ ...form, event_date: e.target.value })} required />
              </Field>
            </div>
            <Field label="Nombre" hint={form.type === 'vaccine' ? 'Ej.: Rabia, Polivalente, Triple felina' : undefined}>
              <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder={eventType(form.type).label} maxLength={80} />
            </Field>
            <Field label="Repetir cada (días)" hint={form.completed ? 'Si lo indicas, Fénix programa la siguiente automáticamente' : 'Al marcarlo hecho se programa la siguiente'}>
              <input type="number" min="1" inputMode="numeric" value={form.recurring_days} onChange={e => setForm({ ...form, recurring_days: e.target.value })} placeholder="Sin repetir" />
            </Field>
            <Field label="Notas" hint="Lote, clínica, indicaciones del vet">
              <textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} maxLength={400} />
            </Field>
            <div className="form-actions">
              <span className="grow" />
              <Button onClick={() => setForm(null)}>Cancelar</Button>
              <Button type="submit" variant="primary" busy={busy}>Guardar</Button>
            </div>
          </form>
        )}
      </Sheet>
    </>
  );
}

function addRecurring(day: string, n: number) {
  const d = new Date(day + 'T12:00');
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

// ─── Medicamentos ───
function MedsPanel({ data, reload }: { data: Overview; reload: () => Promise<void> }) {
  const [form, setForm] = useState<any>(null);
  const { run, busy } = useAction();
  const today = dayKey();
  const current = data.medications.filter(m => medIsCurrent(m, today));
  const past = data.medications.filter(m => !medIsCurrent(m, today));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      await api.addMed(data.pet.id, { ...form, frequency_hours: form.frequency_hours ? Number(form.frequency_hours) : null });
      await reload();
    }, 'Medicamento añadido');
    if (ok) setForm(null);
  };
  const dose = (m: Medication) => run(async () => { await api.giveDose(m.id); await reload(); }, `Dosis de ${m.name} registrada a las ${clock(new Date().toISOString())}`);
  const finish = (m: Medication) => run(async () => { await api.updateMed(m.id, { active: 0, end_date: today }); await reload(); }, 'Tratamiento finalizado');
  const remove = (m: Medication) => { if (confirm(`¿Borrar ${m.name} y su registro de dosis?`)) run(async () => { await api.deleteMed(m.id); await reload(); }); };

  return (
    <>
      <Section title="En tratamiento" id="med-now" action={<Button variant="primary" icon="plus" onClick={() => setForm({ name: '', dosage: '', frequency_hours: '', start_date: today, end_date: '', notes: '' })}>Medicamento</Button>}>
        {current.length ? (
          <ul className="med-list">
            {current.map(m => {
              const next = nextDose(m);
              const late = next && next.getTime() < Date.now() - 15 * 60e3;
              return (
                <li key={m.id} className={`med${late ? ' is-overdue' : ''}`}>
                  <div className="med-main">
                    <p className="med-name"><Icon name="pill" size={14} /> {m.name}{m.dosage ? <span className="muted"> · {m.dosage}</span> : null}</p>
                    <p className="med-meta">
                      {m.frequency_hours ? `Cada ${m.frequency_hours} h` : 'Sin horario fijo'}
                      {m.end_date ? ` · hasta ${shortDate(m.end_date)}` : ''}
                      {m.last_given ? ` · última ${relativeDay(dayKey(new Date(m.last_given)), today)} ${clock(m.last_given)}` : ' · sin dosis registradas'}
                    </p>
                    {next && <p className="med-next">{late ? 'Dosis vencida desde' : 'Próxima dosis'} {dayKey(next) === today ? 'hoy' : shortDate(dayKey(next))} {clock(next.toISOString())}</p>}
                    {m.notes && <p className="muted small">{m.notes}</p>}
                  </div>
                  <div className="med-actions">
                    <Button variant="primary" icon="check" onClick={() => dose(m)}>Dar dosis</Button>
                    <Button variant="quiet" onClick={() => finish(m)}>Finalizar</Button>
                    <IconButton icon="trash" label={`Borrar ${m.name}`} onClick={() => remove(m)} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon="pill" title="Sin tratamientos activos">Cuando el vet indique un medicamento, regístralo aquí con su horario y lleva la cuenta de cada dosis.</Empty>
        )}
      </Section>

      {past.length > 0 && (
        <Section title="Tratamientos anteriores" id="med-past">
          <table className="table">
            <thead><tr><th>Medicamento</th><th>Dosis</th><th>Periodo</th><th><span className="sr">Acciones</span></th></tr></thead>
            <tbody>
              {past.map(m => (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td className="muted">{m.dosage || '—'}</td>
                  <td className="num">{shortDate(m.start_date)} – {shortDate(m.end_date)}</td>
                  <td className="td-act"><IconButton icon="trash" label={`Borrar ${m.name}`} onClick={() => remove(m)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Sheet title="Nuevo medicamento" open={!!form} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="stack">
            <p className="note">Registra solo lo que indicó tu veterinario. Fénix no recomienda medicamentos ni dosis.</p>
            <Field label="Nombre">
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={80} autoFocus />
            </Field>
            <div className="form-grid">
              <Field label="Dosis indicada">
                <input value={form.dosage} onChange={e => setForm({ ...form, dosage: e.target.value })} placeholder="½ pastilla" maxLength={60} />
              </Field>
              <Field label="Cada (horas)">
                <input type="number" min="1" max="720" inputMode="numeric" value={form.frequency_hours} onChange={e => setForm({ ...form, frequency_hours: e.target.value })} placeholder="12" />
              </Field>
              <Field label="Desde">
                <input type="date" value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} />
              </Field>
              <Field label="Hasta (opcional)">
                <input type="date" value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value })} />
              </Field>
            </div>
            <Field label="Notas">
              <textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Con comida" maxLength={300} />
            </Field>
            <div className="form-actions">
              <span className="grow" />
              <Button onClick={() => setForm(null)}>Cancelar</Button>
              <Button type="submit" variant="primary" busy={busy}>Guardar</Button>
            </div>
          </form>
        )}
      </Sheet>
    </>
  );
}

// ─── Peso ───
function WeightChart({ points }: { points: Weight[] }) {
  const W = 320, H = 140, P = { l: 34, r: 10, t: 12, b: 22 };
  const pts = points.slice(-12);
  const vals = pts.map(p => p.kg);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 0.5) { lo -= 0.25; hi += 0.25; }
  const pad = (hi - lo) * 0.15;
  lo -= pad; hi += pad;
  const x = (i: number) => Math.round(P.l + (pts.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (pts.length - 1)));
  const y = (v: number) => Math.round(P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b));
  // Línea escalonada: horizontal y luego vertical, como en una pantalla de 8 bits.
  let d = '';
  pts.forEach((p, i) => {
    if (i === 0) d = `M${x(0)} ${y(p.kg)}`;
    else { const mx = Math.round((x(i - 1) + x(i)) / 2); d += `H${mx}V${y(p.kg)}H${x(i)}`; }
  });
  const ticks = [hi - pad, (hi + lo) / 2, lo + pad];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Evolución del peso: de ${kg(pts[0].kg)} a ${kg(pts[pts.length - 1].kg)}`} shapeRendering="crispEdges">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="chart-grid" />
          <text x={P.l - 6} y={y(t) + 3} textAnchor="end" className="chart-label">{t.toLocaleString('es', { maximumFractionDigits: 1 })}</text>
        </g>
      ))}
      <path d={d} className="chart-line" fill="none" />
      {pts.map((p, i) => (
        <rect key={p.id} x={x(i) - 3} y={y(p.kg) - 3} width={6} height={6} className={`chart-dot${i === pts.length - 1 ? ' last' : ''}`}>
          <title>{`${kg(p.kg)} · ${longDate(p.measured_on)}`}</title>
        </rect>
      ))}
      {pts.map((p, i) => (i === 0 || i === pts.length - 1 || pts.length <= 6) && (
        <text key={'l' + p.id} x={x(i)} y={H - 6} textAnchor={i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 && pts.length > 1 ? 'end' : 'middle'} className="chart-label">{shortDate(p.measured_on)}</text>
      ))}
    </svg>
  );
}

function WeightPanel({ data, reload }: { data: Overview; reload: () => Promise<void> }) {
  const { refreshPets } = useApp();
  const [form, setForm] = useState<{ kg: string; measured_on: string; note: string } | null>(null);
  const { run, busy } = useAction();
  const list = data.weights;
  const rev = useMemo(() => [...list].reverse(), [list]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const ok = await run(async () => {
      await api.addWeight(data.pet.id, { kg: Number(form.kg.replace(',', '.')), measured_on: form.measured_on, note: form.note });
      await reload(); await refreshPets();
    }, 'Peso registrado');
    if (ok) setForm(null);
  };
  const remove = (w: Weight) => run(async () => { await api.deleteWeight(w.id); await reload(); await refreshPets(); });

  return (
    <>
      <Section title="Evolución" id="w-chart" action={<Button variant="primary" icon="plus" onClick={() => setForm({ kg: '', measured_on: dayKey(), note: '' })}>Pesar</Button>}>
        {list.length ? <WeightChart points={list} /> : (
          <Empty icon="scale" title="Sin registros de peso">Pésalo una vez al mes (o en cada visita al vet) para ver cómo evoluciona.</Empty>
        )}
      </Section>
      {list.length > 0 && (
        <Section title="Registros" id="w-list">
          <table className="table">
            <thead><tr><th>Fecha</th><th className="num">Peso</th><th>Nota</th><th><span className="sr">Acciones</span></th></tr></thead>
            <tbody>
              {rev.map((w, i) => {
                const prev = rev[i + 1];
                const diff = prev ? Math.round((w.kg - prev.kg) * 100) / 100 : null;
                return (
                  <tr key={w.id}>
                    <td className="num">{longDate(w.measured_on)}</td>
                    <td className="num strong">{kg(w.kg)}{diff ? <span className={`delta ${diff > 0 ? 'up' : 'down'}`}>{diff > 0 ? '+' : '−'}{Math.abs(diff).toLocaleString('es')}</span> : null}</td>
                    <td className="muted">{w.note || '—'}</td>
                    <td className="td-act"><IconButton icon="trash" label="Borrar registro" onClick={() => remove(w)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      )}
      <Sheet title="Registrar peso" open={!!form} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="stack">
            <div className="form-grid">
              <Field label="Peso (kg)">
                <input type="number" step="0.01" min="0.01" inputMode="decimal" value={form.kg} onChange={e => setForm({ ...form, kg: e.target.value })} required autoFocus />
              </Field>
              <Field label="Fecha">
                <input type="date" value={form.measured_on} onChange={e => setForm({ ...form, measured_on: e.target.value })} required max={dayKey()} />
              </Field>
            </div>
            <Field label="Nota">
              <input value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="Báscula del vet" maxLength={120} />
            </Field>
            <div className="form-actions">
              <span className="grow" />
              <Button onClick={() => setForm(null)}>Cancelar</Button>
              <Button type="submit" variant="primary" busy={busy}>Guardar</Button>
            </div>
          </form>
        )}
      </Sheet>
    </>
  );
}

// ─── Alimentación ───
function FoodPanel({ data, reload }: { data: Overview; reload: () => Promise<void> }) {
  const [form, setForm] = useState<any>(null);
  const { run, busy } = useAction();
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(async () => {
      await api.addFeeding(data.pet.id, { ...form, frequency_per_day: form.frequency_per_day ? Number(form.frequency_per_day) : null });
      await reload();
    }, 'Plan de comida guardado');
    if (ok) setForm(null);
  };
  const remove = (id: string) => run(async () => { await api.deleteFeeding(id); await reload(); });

  return (
    <>
      <Section title="Plan de alimentación" id="food" action={<Button variant="primary" icon="plus" onClick={() => setForm({ food_type: '', brand: '', amount: '', frequency_per_day: '', time_of_day: '', notes: '' })}>Alimento</Button>}>
        {data.feeding.length ? (
          <table className="table">
            <thead><tr><th>Alimento</th><th>Cantidad</th><th>Veces/día</th><th>Notas</th><th><span className="sr">Acciones</span></th></tr></thead>
            <tbody>
              {data.feeding.map(f => (
                <tr key={f.id}>
                  <td><span className="cell-icon"><Icon name="bowl" size={14} /></span>{f.food_type || 'Comida'}{f.brand ? <span className="muted"> · {f.brand}</span> : null}</td>
                  <td>{f.amount || '—'}</td>
                  <td className="num">{f.frequency_per_day || '—'}{f.time_of_day ? <span className="muted"> · {f.time_of_day}</span> : null}</td>
                  <td className="muted">{f.notes || '—'}</td>
                  <td className="td-act"><IconButton icon="trash" label="Borrar alimento" onClick={() => remove(f.id)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty icon="bowl" title="Sin plan de comida">Anota qué come, cuánto y cuántas veces. Es lo primero que pregunta el vet.</Empty>
        )}
      </Section>
      <Sheet title="Alimento" open={!!form} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="stack">
            <div className="form-grid">
              <Field label="Tipo"><input value={form.food_type} onChange={e => setForm({ ...form, food_type: e.target.value })} placeholder="Concentrado, húmedo, BARF" maxLength={60} required autoFocus /></Field>
              <Field label="Marca"><input value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} maxLength={60} /></Field>
              <Field label="Cantidad por toma"><input value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} placeholder="80 g" maxLength={40} /></Field>
              <Field label="Veces al día"><input type="number" min="1" max="12" inputMode="numeric" value={form.frequency_per_day} onChange={e => setForm({ ...form, frequency_per_day: e.target.value })} /></Field>
            </div>
            <Field label="Horario"><input value={form.time_of_day} onChange={e => setForm({ ...form, time_of_day: e.target.value })} placeholder="8:00 y 19:00" maxLength={40} /></Field>
            <Field label="Notas"><textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} maxLength={300} /></Field>
            <div className="form-actions">
              <span className="grow" />
              <Button onClick={() => setForm(null)}>Cancelar</Button>
              <Button type="submit" variant="primary" busy={busy}>Guardar</Button>
            </div>
          </form>
        )}
      </Sheet>
    </>
  );
}
