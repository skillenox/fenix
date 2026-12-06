import { useState } from 'react';
import type { Pet } from '../lib/api';
import { medIsCurrent } from '../lib/care';
import { age, dayKey, kg, longDate, shortDate } from '../lib/dates';
import { eventType, speciesLabel } from '../lib/pets';
import { useApp, useOverview } from '../state';
import { PetSprite } from '../ui/PetSprite';
import { tagStyle } from '../ui/Tag';
import { Button, Empty } from '../ui/kit';

export function CardScreen({ pet }: { pet: Pet }) {
  const { user } = useApp();
  const { data, error, reload } = useOverview(pet.id);
  const [flipped, setFlipped] = useState(false);
  const today = dayKey();

  if (error) return <Empty icon="alert" title="No pudimos cargar la ficha" action={<Button onClick={reload}>Reintentar</Button>}>{error}</Empty>;
  if (!data) return <div className="loading-block" aria-busy="true"><PetSprite pet={pet} size={48} idle /></div>;

  const p = data.pet;
  const meds = data.medications.filter(m => medIsCurrent(m, today));
  const prevent = data.events.filter(e => e.completed && (e.type === 'vaccine' || e.type === 'deworm'))
    .sort((a, b) => (b.completed_at || b.event_date).localeCompare(a.completed_at || a.event_date));
  const pending = data.events.filter(e => !e.completed).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 5);
  const visits = data.events.filter(e => e.completed && !['vaccine', 'deworm'].includes(e.type)).slice(0, 5);
  const weights = data.weights.slice(-4).reverse();
  const food = data.feeding[0];
  const sex = p.sex === 'f' ? 'Hembra' : p.sex === 'm' ? 'Macho' : '—';
  const neutered = p.neutered == null ? '—' : p.neutered ? 'Sí' : 'No';

  return (
    <div className="screen ficha" style={tagStyle(p)}>
      <div className="screen-head no-print">
        <h1>Ficha para el vet</h1>
        <Button variant="primary" icon="print" onClick={() => window.print()}>Imprimir o guardar PDF</Button>
      </div>

      <div className="flip-wrap no-print">
        <button type="button" className={`flip${flipped ? ' is-flipped' : ''}`} onClick={() => setFlipped(f => !f)} aria-pressed={flipped}
          aria-label={flipped ? 'Ver el frente de la placa' : 'Voltear la placa'}>
          <span className="flip-face flip-front">
            <span className="tag-hole big" aria-hidden />
            <PetSprite pet={p} size={96} />
            <span className="flip-name">{p.name}</span>
            <span className="flip-sub">{speciesLabel(p.species)}{p.breed ? ` · ${p.breed}` : ''}</span>
            <span className="flip-hint">Toca para voltear</span>
          </span>
          <span className="flip-face flip-back">
            <span className="tag-hole big" aria-hidden />
            <span className="flip-rows">
              <span><b>Alergias</b>{p.allergies || 'Ninguna registrada'}</span>
              <span><b>Condiciones</b>{p.conditions || 'Ninguna registrada'}</span>
              <span><b>Medicación</b>{meds.length ? meds.map(m => m.name).join(', ') : 'Ninguna'}</span>
              <span><b>Chip</b>{p.microchip || '—'}</span>
              <span><b>Vet</b>{[p.vet_name, p.vet_phone].filter(Boolean).join(' · ') || '—'}</span>
            </span>
          </span>
        </button>
      </div>

      <article className="sheet-doc" aria-label={`Ficha clínica de ${p.name}`}>
        <header className="doc-head">
          <PetSprite pet={p} size={64} />
          <div>
            <h2>{p.name}</h2>
            <p>{speciesLabel(p.species)}{p.breed ? ` · ${p.breed}` : ''} · {age(p.birth_date) || 'edad sin indicar'}</p>
          </div>
          <p className="doc-date">Generada el {longDate(today)}<br />con Fénix</p>
        </header>

        <dl className="doc-grid">
          <div><dt>Nacimiento</dt><dd>{longDate(p.birth_date)}</dd></div>
          <div><dt>Sexo</dt><dd>{sex}</dd></div>
          <div><dt>Esterilizado</dt><dd>{neutered}</dd></div>
          <div><dt>Peso actual</dt><dd>{kg(p.weight)}</dd></div>
          <div><dt>Microchip</dt><dd>{p.microchip || '—'}</dd></div>
          <div><dt>Tutor</dt><dd>{user?.name}</dd></div>
          <div className="span2"><dt>Alergias</dt><dd>{p.allergies || 'Ninguna registrada'}</dd></div>
          <div className="span2"><dt>Condiciones / crónicos</dt><dd>{p.conditions || 'Ninguna registrada'}</dd></div>
          <div className="span2"><dt>Veterinario habitual</dt><dd>{[p.vet_name, p.vet_phone].filter(Boolean).join(' · ') || '—'}</dd></div>
        </dl>

        <h3>Medicación actual</h3>
        {meds.length ? (
          <table className="table"><thead><tr><th>Medicamento</th><th>Dosis</th><th>Frecuencia</th><th>Desde</th></tr></thead>
            <tbody>{meds.map(m => <tr key={m.id}><td>{m.name}</td><td>{m.dosage || '—'}</td><td>{m.frequency_hours ? `cada ${m.frequency_hours} h` : '—'}</td><td className="num">{shortDate(m.start_date)}</td></tr>)}</tbody>
          </table>
        ) : <p className="muted">Ninguna.</p>}

        <h3>Vacunas y desparasitación</h3>
        {prevent.length ? (
          <table className="table"><thead><tr><th>Fecha</th><th>Tipo</th><th>Producto</th><th>Notas</th></tr></thead>
            <tbody>{prevent.map(e => <tr key={e.id}><td className="num">{longDate(e.completed_at || e.event_date)}</td><td>{eventType(e.type).label}</td><td>{e.title}</td><td className="muted">{e.description || ''}</td></tr>)}</tbody>
          </table>
        ) : <p className="muted">Sin registros.</p>}

        <div className="doc-two">
          <div>
            <h3>Próximo</h3>
            {pending.length ? <ul className="doc-list-plain">{pending.map(e => <li key={e.id}><span className="num">{shortDate(e.event_date)}</span> {e.title}</li>)}</ul> : <p className="muted">Nada programado.</p>}
          </div>
          <div>
            <h3>Peso reciente</h3>
            {weights.length ? <ul className="doc-list-plain">{weights.map(w => <li key={w.id}><span className="num">{shortDate(w.measured_on)}</span> {kg(w.kg)}</li>)}</ul> : <p className="muted">Sin registros.</p>}
          </div>
        </div>

        {visits.length > 0 && (
          <>
            <h3>Últimas consultas y cuidados</h3>
            <ul className="doc-list-plain">{visits.map(e => <li key={e.id}><span className="num">{shortDate(e.completed_at || e.event_date)}</span> {e.title}{e.description ? ` — ${e.description}` : ''}</li>)}</ul>
          </>
        )}

        {food && (
          <>
            <h3>Alimentación</h3>
            <p>{[food.food_type, food.brand, food.amount && `${food.amount} por toma`, food.frequency_per_day && `${food.frequency_per_day} veces al día`].filter(Boolean).join(' · ')}</p>
          </>
        )}

        {p.notes && (<><h3>Notas del tutor</h3><p>{p.notes}</p></>)}
      </article>
    </div>
  );
}
