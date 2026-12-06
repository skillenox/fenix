import { PIX } from './petmap';
import type { Pet } from '../lib/api';

// Sprites 16×16 del dataset CC0 Angais/pixel-art-atlas-1.4m (atlas en public/sprites/pets.png,
// generado con tools/pets.json). `pet.coat` guarda la clave elegida, p. ej. "dog-3".
const ATLAS = '/sprites/pets.png?v=2';
const ATLAS_W = 256;

export function spriteOptions(species: string) {
  const keys = Object.keys(PIX).filter(k => k.startsWith(species + '-'));
  return keys.length ? keys : Object.keys(PIX).filter(k => k.startsWith('dog-'));
}

export function spriteKey(pet: Pick<Pet, 'coat' | 'species'>) {
  if (pet.coat && PIX[pet.coat] && pet.coat.startsWith(pet.species + '-')) return pet.coat;
  return spriteOptions(pet.species)[0];
}

interface Props {
  pet: Pick<Pet, 'species' | 'coat'> & Partial<Pick<Pet, 'tag_color' | 'room_slot'>>;
  size?: number;
  idle?: boolean;
  title?: string;
}

export function PetSprite({ pet, size = 64, idle = false, title }: Props) {
  const [x, y] = PIX[spriteKey(pet)];
  const k = size / 16;
  return (
    <span
      className={`sprite${idle ? ' sprite-idle' : ''}`}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${ATLAS})`,
        backgroundSize: `${ATLAS_W * k}px auto`,
        backgroundPosition: `${-x * k}px ${-y * k}px`,
      }}
    />
  );
}
