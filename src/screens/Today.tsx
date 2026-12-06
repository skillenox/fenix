import { useMemo, useState } from 'react';
import { api, type Pet, type Task } from '../lib/api';
import { agenda, checkedOn, mood, streak, type AgendaItem, type Mood } from '../lib/care';
import { addDays, age, clock, dayKey, kg, relativeDay, shortDate } from '../lib/dates';
import { eventType, speciesLabel, TASK_KINDS, taskIcon } from '../lib/pets';
import { go } from '../route';
import { useApp, useOverview } from '../state';
import { Icon } from '../ui/Icon';
import { PetSprite } from '../ui/PetSprite';
import { Tag, tagStyle } from '../ui/Tag';
import { Button, Empty, Field, IconButton, Section, Sheet, useAction } from '../ui/kit';
import { PetEditor } from './PetEditor';

const WEEKDAYS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

export function PetHeader({ pet, weightDelta, children, onChanged, feel }: {
  pet: Pet; weightDelta?: number | null; children?: React.ReactNode; onChanged?: () => void; feel?: Mood;
}) {
  const [editing, setEditing] = useState(false);
  const facts = [speciesLabel(pet.species), pet.breed, age(pet.birth_date), pet.sex === 'f' ? 'hembra' : pet.sex === 'm' ? 'macho' : null]
    .filter(Boolean).join(' · ');
  return (
    <header className="pet-head">
      <div className="pet-stage" data-mood={feel?.id}>
        <PetSprite pet={pet} size={112} idle title={`${pet.name}, ${speciesLabel(pet.species).toLowerCase()}`} />
        {feel?.text && <span className="mood" role="status">{feel.text}</span>}
      </div>
      <div className="pet-id">
        <Tag pet={pet} className="tag-lg swing" />
        <p className="pet-facts">{facts}</p>
        {pet.personality && <p className="pet-quote">“{pet.personality}”</p>}
        <dl className="pet-stats">
          <div>
            <dt>Peso</dt>
            <dd>
              {kg(pet.weight)}
              {weightDelta != null && weightDelta !== 0 && (
                <span className={`delta ${weightDelta > 0 ? 'up' : 'down'}`}>{weightDelta > 0 ? '+' : '−'}{Math.abs(weightDelta).toLocaleString('es', { maximumFractionDigits: 2 })}</span>
              )}
            </dd>
          </div>
          {children}
        </dl>
      </div>
      <div className="pet-actions">
        <IconButton icon="edit" label={`Editar a ${pet.name}`} onClick={() => setEditing(true)} />
        <IconButton icon="flip" label="Voltear placa: ficha para el vet" onClick={() => go('ficha')} />
      </div>
      <PetEditor open={editing} pet={pet} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged?.(); }} />
    </header>
  );
}

export function TodayScreen({ pet }: { pet: Pet }) {
  const { refreshPets } = useApp();
  const { data, error, reload } = useOverview(pet.id);
  const [editTasks, setEditTasks] = useState(false);
  const [newTask, setNewTask] = useState<Partial<Task> | null>(null);
  const { run } = useAction();
  const today = dayKey();

  const done = useMemo(() => (data ? checkedOn(data, today) : new Set<string>()), [data, today]);
  const items = useMemo(() => (data ? agenda(data, today) : []), [data, today]);
  const feel = useMemo(() => (data ? mood(data, items, today) : undefined), [data, items, today]);
  const siguiente = items[0];

  if (error) return <Empty icon="alert" title="No pudimos cargar a tu mascota" action={<Button onClick={reload}>Reintentar</Button>}>{error}</Empty>;
  if (!data) return <div className="loading-block" aria-busy="true"><PetSprite pet={pet} size={48} idle /></div>;

  const tasks = data.routine.tasks;
  const ws = data.weights;
  const delta = ws.length > 1 ? Math.round((ws[ws.length - 1].kg - ws[ws.length - 2].kg) * 100) / 100 : null;
  const days = streak(data, today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const dayFull = (d: string) => tasks.length > 0 && checkedOn(data, d).size >= tasks.length;

  const toggle = (t: Task) => {
    const on = !done.has(t.id);
    run(async () => { await api.checkTask(t.id, today, on); await reload(); });
  };

  const complete = (i: AgendaItem) => run(async () => {
    if (i.kind === 'dose') await api.giveDose(i.med.id);
    else await api.completeEvent(i.ev.id, today);
    await reload();
    await refreshPets();
  }, i.kind === 'dose' ? `Dosis de ${i.title} registrada` : `${i.title}: hecho`);

  const removeTask = (t: Task) => run(async () => { await api.updateTask(t.id, { active: 0 }); await reload(); });

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask?.label?.trim()) return;
    const ok = await run(async () => { await api.addTask(pet.id, newTask); await reload(); });
    if (ok) setNewTask(null);
  };

  return (
    <div className="screen" style={tagStyle(data.pet)}>
      <PetHeader pet={data.pet} weightDelta={delta} onChanged={reload} feel={feel}>
        <div>
          <dt>Racha</dt>
          <dd>{days} {days === 1 ? 'día' : 'días'}</dd>
        </div>
        {siguiente && (
          <div className={siguiente.overdue ? 'is-overdue' : ''}>
            <dt>{siguiente.overdue ? 'Vencido' : 'Próximo'}</dt>
            <dd>
              {siguiente.title}
              <span className="delta">
                {siguiente.kind === 'dose'
                  ? `${dayKey(siguiente.at) === today ? '' : relativeDay(dayKey(siguiente.at), today) + ' '}${clock(siguiente.at.toISOString())}`
                  : relativeDay(siguiente.day, today)}
              </span>
            </dd>
          </div>
        )}
      </PetHeader>

      <div className="cols">
        <Section
          title={`Hoy · ${done.size}/${tasks.length}`}
          id="sec-hoy"
          action={
            <div className="row-tight">
              {editTasks && <Button icon="plus" variant="quiet" onClick={() => setNewTask({ kind: 'food', label: '' })}>Tarea</Button>}
              <Button variant="quiet" onClick={() => setEditTasks(v => !v)}>{editTasks ? 'Listo' : 'Editar'}</Button>
            </div>
          }
        >
          {tasks.length ? (
            <>
              <div className="meter" aria-hidden>
                {tasks.map(t => <span key={t.id} className={done.has(t.id) ? 'on' : ''} />)}
              </div>
              <ul className="checklist">
                {tasks.map(t => (
                  <li key={t.id}>
                    <button type="button" className={`check-row${done.has(t.id) ? ' is-done' : ''}`} aria-pressed={done.has(t.id)} onClick={() => toggle(t)} disabled={editTasks}>
                      <span className="check-box" aria-hidden>{done.has(t.id) && <Icon name="check" size={14} />}</span>
                      <Icon name={taskIcon(t.kind)} size={16} />
                      <span className="check-label">{t.label}</span>
                      {t.time_hint && <span className="check-time">{t.time_hint}</span>}
                    </button>
                    {editTasks && <IconButton icon="trash" label={`Quitar ${t.label}`} onClick={() => removeTask(t)} />}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty icon="today" title="Sin rutina" action={<Button icon="plus" onClick={() => setNewTask({ kind: 'food', label: '' })}>Añadir tarea</Button>}>
              Añade lo que haces cada día: comida, agua, paseo.
            </Empty>
          )}
          <div className="week" aria-label="Últimos 7 días">
            {week.map(d => (
              <div key={d} className={`week-day${dayFull(d) ? ' full' : ''}${d === today ? ' today' : ''}`}>
                <span className="week-cell" title={dayFull(d) ? 'Rutina completa' : 'Rutina incompleta'} />
                <span className="week-label">{WEEKDAYS[new Date(d + 'T12:00').getDay()]}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Próximo" id="sec-prox" action={<Button variant="quiet" onClick={() => go('salud')}>Ver salud</Button>}>
          {items.length ? (
            <ul className="agenda">
              {items.slice(0, 7).map(i => (
                <li key={i.kind + i.id} className={`agenda-row${i.overdue ? ' is-overdue' : ''}`}>
                  <span className="agenda-icon"><Icon name={i.kind === 'dose' ? 'pill' : eventType(i.ev.type).icon} size={16} /></span>
                  <span className="agenda-main">
                    <span className="agenda-title">{i.title}{i.kind === 'dose' && i.detail ? ` · ${i.detail}` : ''}</span>
                    <span className="agenda-when">
                      {i.overdue ? 'Vencido · ' : ''}
                      {i.kind === 'dose'
                        ? `${dayKey(i.at) === today ? 'hoy' : relativeDay(dayKey(i.at), today)} ${clock(i.at.toISOString())}`
                        : `${shortDate(i.day)} · ${relativeDay(i.day, today)}`}
                    </span>
                  </span>
                  <Button variant={i.overdue ? 'plain' : 'quiet'} icon="check" onClick={() => complete(i)}>
                    {i.kind === 'dose' ? 'Dar' : 'Hecho'}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="star" title="Nada pendiente" action={<Button icon="plus" onClick={() => go('salud')}>Programar vacuna o cita</Button>}>
              Programa vacunas, desparasitaciones y citas para que aparezcan aquí.
            </Empty>
          )}
        </Section>
      </div>

      <Sheet title="Nueva tarea diaria" open={!!newTask} onClose={() => setNewTask(null)}>
        {newTask && (
          <form onSubmit={addTask} className="stack">
            <Field label="Tarea">
              <input value={newTask.label || ''} onChange={e => setNewTask({ ...newTask, label: e.target.value })} required maxLength={60} placeholder="Cepillar dientes" autoFocus />
            </Field>
            <div className="form-grid">
              <Field label="Tipo">
                <select value={newTask.kind} onChange={e => setNewTask({ ...newTask, kind: e.target.value })}>
                  {TASK_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
                </select>
              </Field>
              <Field label="Hora (opcional)">
                <input type="time" value={newTask.time_hint || ''} onChange={e => setNewTask({ ...newTask, time_hint: e.target.value })} />
              </Field>
            </div>
            <div className="form-actions">
              <span className="grow" />
              <Button onClick={() => setNewTask(null)}>Cancelar</Button>
              <Button type="submit" variant="primary" disabled={!newTask.label?.trim()}>Añadir</Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}
