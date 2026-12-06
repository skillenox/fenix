import { useEffect, useState } from 'react';
import { api, type Pet } from '../lib/api';
import { SPECIES, TAGS } from '../lib/pets';
import { dayKey } from '../lib/dates';
import { useApp } from '../state';
import { PetSprite, spriteKey, spriteOptions } from '../ui/PetSprite';
import { Tag } from '../ui/Tag';
import { Button, Field, Sheet, useAction } from '../ui/kit';

type Draft = Partial<Pet> & { weight_in?: string };

function blank(slot: number): Draft {
  return { name: '', species: 'dog', coat: 'dog-0', tag_color: TAGS[slot % TAGS.length].id, sex: null, neutered: 0, room_slot: slot };
}

export function PetForm({ draft, set, isNew }: { draft: Draft; set: (d: Draft) => void; isNew: boolean }) {
  const up = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    set({ ...draft, [k]: e.target.value });
  const preview = { ...draft, name: draft.name?.trim() || 'NOMBRE' } as Pet;

  return (
    <div className="pet-form">
      <div className="pet-preview">
        <div className="pet-preview-stage"><PetSprite pet={preview} size={96} idle /></div>
        <Tag pet={preview} className="tag-lg" />
      </div>

      <Field label="Nombre">
        <input value={draft.name || ''} onChange={up('name')} maxLength={24} required autoComplete="off" placeholder="Luna" />
      </Field>

      <fieldset className="choice">
        <legend>Especie</legend>
        <div className="choice-grid">
          {SPECIES.map(s => (
            <label key={s.id} className={`choice-tile${draft.species === s.id ? ' is-on' : ''}`}>
              <input type="radio" name="species" value={s.id} checked={draft.species === s.id} onChange={() => set({ ...draft, species: s.id, coat: `${s.id}-0` })} />
              <PetSprite pet={{ species: s.id, coat: `${s.id}-0` }} size={40} />
              <span>{s.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="choice">
        <legend>Cuál se parece más</legend>
        <div className="sprite-grid">
          {spriteOptions(draft.species || 'dog').map((k, i) => (
            <label key={k} className={`sprite-pick${spriteKey(preview) === k ? ' is-on' : ''}`}>
              <input type="radio" name="coat" value={k} checked={spriteKey(preview) === k} onChange={() => set({ ...draft, coat: k })} />
              <PetSprite pet={{ species: draft.species || 'dog', coat: k }} size={48} />
              <span className="sr">Opción {i + 1}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="choice">
        <legend>Color de la placa</legend>
        <div className="swatches">
          {TAGS.map(t => (
            <label key={t.id} className={`swatch${draft.tag_color === t.id ? ' is-on' : ''}`} title={t.label}>
              <input type="radio" name="tag" value={t.id} checked={draft.tag_color === t.id} onChange={() => set({ ...draft, tag_color: t.id })} />
              <span className="swatch-chip" style={{ background: t.fill, boxShadow: `inset 3px 3px 0 ${t.shine}` }} />
              <span className="sr">{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="form-grid">
        <Field label="Nacimiento" hint="Aproximado vale">
          <input type="date" value={draft.birth_date || ''} onChange={up('birth_date')} max={new Date().toISOString().slice(0, 10)} />
        </Field>
        <Field label="Raza">
          <input value={draft.breed || ''} onChange={up('breed')} placeholder="Mestizo" maxLength={60} />
        </Field>
        <Field label="Sexo">
          <select value={draft.sex || ''} onChange={up('sex')}>
            <option value="">Sin indicar</option>
            <option value="f">Hembra</option>
            <option value="m">Macho</option>
          </select>
        </Field>
        <Field label="Esterilizado">
          <select value={draft.neutered == null ? '' : String(draft.neutered)} onChange={e => set({ ...draft, neutered: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Sin indicar</option>
            <option value="1">Sí</option>
            <option value="0">No</option>
          </select>
        </Field>
        {isNew && (
          <Field label="Peso actual (kg)">
            <input type="number" inputMode="decimal" step="0.01" min="0" value={draft.weight_in || ''} onChange={up('weight_in')} placeholder="4,2" />
          </Field>
        )}
        <Field label="Microchip">
          <input value={draft.microchip || ''} onChange={up('microchip')} inputMode="numeric" maxLength={30} />
        </Field>
      </div>

      <Field label="Alergias" wide>
        <textarea value={draft.allergies || ''} onChange={up('allergies')} rows={2} placeholder="Ninguna conocida" maxLength={400} />
      </Field>
      <Field label="Condiciones o tratamientos crónicos" wide>
        <textarea value={draft.conditions || ''} onChange={up('conditions')} rows={2} maxLength={400} />
      </Field>
      <div className="form-grid">
        <Field label="Veterinaria / clínica">
          <input value={draft.vet_name || ''} onChange={up('vet_name')} maxLength={80} />
        </Field>
        <Field label="Teléfono del vet">
          <input type="tel" value={draft.vet_phone || ''} onChange={up('vet_phone')} maxLength={30} />
        </Field>
      </div>
      <Field label="Personalidad" hint="Una frase: lo que le gusta, lo que le asusta" wide>
        <input value={draft.personality || ''} onChange={up('personality')} maxLength={120} placeholder="Duerme al sol y odia la aspiradora" />
      </Field>
    </div>
  );
}

export function toPayload(d: Draft): Partial<Pet> {
  const { weight_in, ...rest } = d;
  const out: Partial<Pet> = { ...rest, name: (d.name || '').trim() };
  if (weight_in) {
    out.weight = Number(String(weight_in).replace(',', '.'));
    (out as any).measured_on = dayKey();
  }
  delete (out as any).id;
  delete (out as any).user_id;
  delete (out as any).created_at;
  delete (out as any).avatar_pixels;
  delete (out as any).color;
  delete (out as any).house_config;
  return out;
}

export function PetEditor({ open, onClose, onSaved, pet }: {
  open: boolean; onClose: () => void; onSaved: (p: Pet) => void; pet?: Pet;
}) {
  const { pets, refreshPets } = useApp();
  const [draft, setDraft] = useState<Draft>(() => pet || blank(pets.length));
  const { busy, run } = useAction();

  useEffect(() => {
    if (open) setDraft(pet ? { ...pet } : blank(pets.length));
  }, [open, pet]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    let saved: Pet | null = null;
    const ok = await run(async () => {
      saved = pet ? await api.updatePet(pet.id, toPayload(draft)) : await api.createPet(toPayload(draft));
      await refreshPets();
    }, pet ? 'Cambios guardados' : `${draft.name?.trim()} ya tiene su placa`);
    if (ok && saved) onSaved(saved);
  };

  const remove = async () => {
    if (!pet) return;
    if (!confirm(`¿Borrar a ${pet.name}? Se borran su historial, documentos y rutina. No se puede deshacer.`)) return;
    const ok = await run(async () => { await api.deletePet(pet.id); await refreshPets(); }, `${pet.name} fue borrado`);
    if (ok) onClose();
  };

  return (
    <Sheet title={pet ? `Editar a ${pet.name}` : 'Nueva mascota'} open={open} onClose={onClose}>
      <form onSubmit={save}>
        <PetForm draft={draft} set={setDraft} isNew={!pet} />
        <div className="form-actions">
          {pet && <Button variant="danger" icon="trash" onClick={remove}>Borrar</Button>}
          <span className="grow" />
          <Button onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" busy={busy} disabled={!draft.name?.trim()}>
            {pet ? 'Guardar' : 'Crear placa'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
