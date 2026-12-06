import type { CareEvent, Medication, Overview } from './api';
import { addDays, dayKey } from './dates';

export function checkedOn(o: Overview, day: string) {
  return new Set(o.routine.checks.filter(c => c.day === day).map(c => c.task_id));
}

// Días seguidos con toda la rutina cumplida. Si hoy aún no está completo, la racha cuenta desde ayer.
export function streak(o: Overview, today = dayKey()) {
  const tasks = o.routine.tasks;
  if (!tasks.length) return 0;
  const byDay = new Map<string, number>();
  for (const c of o.routine.checks) byDay.set(c.day, (byDay.get(c.day) || 0) + 1);
  const full = (d: string) => (byDay.get(d) || 0) >= tasks.length;
  let day = full(today) ? today : addDays(today, -1);
  let n = 0;
  while (full(day)) { n++; day = addDays(day, -1); }
  return n;
}

export function medIsCurrent(m: Medication, today = dayKey()) {
  if (!m.active) return false;
  if (m.start_date && m.start_date > today) return false;
  if (m.end_date && m.end_date < today) return false;
  return true;
}

export function nextDose(m: Medication): Date | null {
  if (!m.frequency_hours) return null;
  if (!m.last_given) return new Date();
  return new Date(new Date(m.last_given).getTime() + m.frequency_hours * 3600e3);
}

export type AgendaItem =
  | { kind: 'event'; id: string; title: string; day: string; overdue: boolean; ev: CareEvent }
  | { kind: 'dose'; id: string; title: string; detail: string; at: Date; overdue: boolean; med: Medication };

export function agenda(o: Overview, today = dayKey()): AgendaItem[] {
  const events: AgendaItem[] = o.events
    .filter(e => !e.completed)
    .map(e => ({ kind: 'event', id: e.id, title: e.title, day: e.event_date.slice(0, 10), overdue: e.event_date.slice(0, 10) < today, ev: e }));
  const now = Date.now();
  const doses: AgendaItem[] = o.medications.filter(m => medIsCurrent(m, today) && m.frequency_hours).map(m => {
    const at = nextDose(m)!;
    return {
      kind: 'dose', id: m.id, title: m.name, detail: m.dosage || '', at,
      overdue: at.getTime() < now - 15 * 60e3, med: m,
    };
  });
  const key = (i: AgendaItem) => (i.kind === 'event' ? i.day + 'T12:00' : dayKey(i.at) + 'T' + i.at.toTimeString().slice(0, 5));
  return [...events, ...doses].sort((a, b) => key(a).localeCompare(key(b)));
}

// Contexto para la IA: datos de la mascota en prosa breve.
export function petContext(o: Overview) {
  const p = o.pet;
  const parts = [`Nombre: ${p.name}. Especie: ${p.species}.`];
  if (p.breed) parts.push(`Raza: ${p.breed}.`);
  if (p.birth_date) parts.push(`Nacimiento: ${p.birth_date}.`);
  if (p.sex) parts.push(`Sexo: ${p.sex === 'f' ? 'hembra' : 'macho'}${p.neutered ? ', esterilizado/a' : ''}.`);
  if (p.weight) parts.push(`Peso actual: ${p.weight} kg.`);
  if (p.allergies) parts.push(`Alergias: ${p.allergies}.`);
  if (p.conditions) parts.push(`Condiciones conocidas: ${p.conditions}.`);
  const meds = o.medications.filter(m => medIsCurrent(m));
  if (meds.length) parts.push(`Medicación activa (indicada por su vet): ${meds.map(m => `${m.name}${m.dosage ? ' ' + m.dosage : ''}`).join(', ')}.`);
  const vacc = o.events.filter(e => e.completed && (e.type === 'vaccine' || e.type === 'deworm')).slice(0, 4);
  if (vacc.length) parts.push(`Últimas vacunas/desparasitaciones: ${vacc.map(e => `${e.title} (${(e.completed_at || e.event_date).slice(0, 10)})`).join(', ')}.`);
  const food = o.feeding[0];
  if (food) parts.push(`Alimentación: ${[food.food_type, food.brand, food.amount].filter(Boolean).join(', ')}.`);
  return parts.join(' ');
}

// Cómo se siente la mascota según lo de hoy: el sprite y su globo lo muestran sin abrir ninguna sección.
export type Mood = { id: 'feliz' | 'espera' | 'malito' | 'tranquilo'; text: string };
const ANTOJO: Record<string, string> = { food: 'Tengo hambre', water: 'Tengo sed', walk: '¿Paseo?', play: '¿Jugamos?', clean: 'Me falta aseo' };

export function mood(o: Overview, items: AgendaItem[], today = dayKey(), now = new Date()): Mood {
  const vencido = items.find(i => i.overdue);
  if (vencido) return { id: 'malito', text: vencido.kind === 'dose' ? `Me toca ${vencido.title}` : `${vencido.title} vencida` };
  const tasks = o.routine.tasks;
  const done = checkedOn(o, today);
  if (tasks.length && done.size >= tasks.length) return { id: 'feliz', text: '¡Todo listo!' };
  const hora = now.toTimeString().slice(0, 5);
  const atrasada = tasks.find(t => !done.has(t.id) && t.time_hint && t.time_hint <= hora);
  if (atrasada) return { id: 'espera', text: ANTOJO[atrasada.kind] || `Falta: ${atrasada.label}` };
  return { id: 'tranquilo', text: '' };
}
