import { useState } from 'react';
import { api } from '../lib/api';
import { TAGS } from '../lib/pets';
import { useApp } from '../state';
import { Button, useAction } from '../ui/kit';
import { PetForm, toPayload } from './PetEditor';

export function Welcome() {
  const { user, refreshPets, setActive, signOut } = useApp();
  const [draft, setDraft] = useState<any>({ name: '', species: 'dog', coat: 'dog-0', tag_color: TAGS[0].id, neutered: null });
  const { busy, run } = useAction();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      const p = await api.createPet(toPayload(draft));
      setActive(p.id);
      await refreshPets();
    });
  };

  return (
    <div className="welcome">
      <header className="welcome-head">
        <span className="wordmark">FÉNIX</span>
        <button type="button" className="link-btn on-dark" onClick={signOut}>Salir</button>
      </header>
      <form className="welcome-body" onSubmit={save}>
        <h1>Hola, {user?.name?.split(' ')[0]}. Hagamos la placa de tu primera mascota.</h1>
        <p className="lead">
          La placa es su identificación en Fénix: desde ella llevas su rutina, su salud y sus documentos.
          Solo el nombre es obligatorio; lo demás lo puedes completar después.
        </p>
        <PetForm draft={draft} set={setDraft} isNew />
        <div className="form-actions">
          <span className="grow" />
          <Button type="submit" variant="primary" busy={busy} disabled={!draft.name?.trim()}>Crear placa</Button>
        </div>
      </form>
    </div>
  );
}
