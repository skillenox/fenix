import type { Pet } from './api';

export const SPECIES: { id: string; label: string; noun: string }[] = [
  { id: 'dog', label: 'Perro', noun: 'perro' },
  { id: 'cat', label: 'Gato', noun: 'gato' },
  { id: 'rabbit', label: 'Conejo', noun: 'conejo' },
  { id: 'bird', label: 'Ave', noun: 'ave' },
  { id: 'hamster', label: 'Roedor', noun: 'roedor' },
  { id: 'fish', label: 'Pez', noun: 'pez' },
  { id: 'reptile', label: 'Reptil', noun: 'reptil' },
  { id: 'bug', label: 'Bicho', noun: 'bicho' },
];

export function speciesLabel(id: string) {
  return SPECIES.find(s => s.id === id)?.label || 'Mascota';
}

// Colores de placa: aluminio anodizado. `ink` es el tono del grabado sobre la placa.
export const TAGS: { id: string; label: string; fill: string; ink: string; shine: string }[] = [
  { id: 'red', label: 'Rojo', fill: '#d9454b', ink: '#5c0f14', shine: '#f39a9c' },
  { id: 'cobalt', label: 'Cobalto', fill: '#3a6fd8', ink: '#0d2156', shine: '#9dbcf5' },
  { id: 'gold', label: 'Oro', fill: '#e3aa2b', ink: '#5a3c02', shine: '#f8dc8d' },
  { id: 'lime', label: 'Lima', fill: '#79bf3f', ink: '#22440a', shine: '#c3ea9b' },
  { id: 'violet', label: 'Violeta', fill: '#8a5bd6', ink: '#2c1259', shine: '#c9b0f2' },
  { id: 'teal', label: 'Turquesa', fill: '#1ea5a6', ink: '#05393a', shine: '#8fdcdc' },
  { id: 'pink', label: 'Rosa', fill: '#e2629c', ink: '#5a0d31', shine: '#f5b3d0' },
  { id: 'orange', label: 'Naranja', fill: '#e8792f', ink: '#5a2502', shine: '#f7bf93' },
];

export function tagOf(pet?: Pick<Pet, 'tag_color' | 'room_slot'> | null) {
  const found = TAGS.find(t => t.id === pet?.tag_color);
  return found || TAGS[(pet?.room_slot ?? 0) % TAGS.length];
}

export const EVENT_TYPES: { id: string; label: string; icon: string; every?: number }[] = [
  { id: 'vaccine', label: 'Vacuna', icon: 'syringe', every: 365 },
  { id: 'deworm', label: 'Desparasitación', icon: 'shield', every: 90 },
  { id: 'vet', label: 'Consulta vet', icon: 'cross' },
  { id: 'checkup', label: 'Control', icon: 'cross', every: 180 },
  { id: 'grooming', label: 'Peluquería', icon: 'scissors' },
  { id: 'bath', label: 'Baño', icon: 'drop', every: 30 },
  { id: 'other', label: 'Otro', icon: 'star' },
];

export function eventType(id: string) {
  return EVENT_TYPES.find(t => t.id === id) || EVENT_TYPES[EVENT_TYPES.length - 1];
}

export const TASK_KINDS: { id: string; label: string; icon: string }[] = [
  { id: 'food', label: 'Comida', icon: 'bowl' },
  { id: 'water', label: 'Agua', icon: 'drop' },
  { id: 'walk', label: 'Paseo', icon: 'paw' },
  { id: 'clean', label: 'Limpieza', icon: 'broom' },
  { id: 'play', label: 'Juego', icon: 'star' },
  { id: 'other', label: 'Otra', icon: 'check' },
];

export function taskIcon(kind: string) {
  return TASK_KINDS.find(k => k.id === kind)?.icon || 'check';
}

export const DOC_CATEGORIES: { id: string; label: string }[] = [
  { id: 'prescription', label: 'Receta' },
  { id: 'lab', label: 'Laboratorio' },
  { id: 'vaccines', label: 'Carnet de vacunas' },
  { id: 'report', label: 'Informe vet' },
  { id: 'invoice', label: 'Factura' },
  { id: 'other', label: 'Otro' },
];

export function docCategory(id: string) {
  return DOC_CATEGORIES.find(c => c.id === id)?.label || 'Otro';
}
