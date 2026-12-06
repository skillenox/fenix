import type { CSSProperties, ReactNode } from 'react';
import { tagOf } from '../lib/pets';
import type { Pet } from '../lib/api';

export function tagStyle(pet: Pick<Pet, 'tag_color' | 'room_slot'>): CSSProperties {
  const t = tagOf(pet);
  return { ['--tag' as any]: t.fill, ['--tag-ink' as any]: t.ink, ['--tag-shine' as any]: t.shine };
}

// Placa de collar: el agujero arriba, el nombre grabado.
export function Tag({ pet, children, className = '' }: { pet: Pet; children?: ReactNode; className?: string }) {
  return (
    <span className={`tag ${className}`.trim()} style={tagStyle(pet)}>
      <span className="tag-hole" aria-hidden />
      <span className="tag-name">{pet.name}</span>
      {children}
    </span>
  );
}
