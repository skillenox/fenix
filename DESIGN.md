# Fénix · sistema visual

Mundo: **placas de collar en pixel art**. Cada mascota es su placa de aluminio anodizado; la app se organiza alrededor de la placa activa. Acero cepillado de fondo, tinta grafito, color solo en placas, estados y datos.

## Principios
- **Color en cuarentena.** Los colores anodizados viven en la placa, el retrato, la racha y las series de datos. El chrome es neutro (acero/grafito).
- **Estado por inversión.** Lo urgente (vacuna vencida, dosis atrasada) se invierte a bloque sólido rojo con texto blanco. Seleccionado = bloque de tinta con texto claro.
- **Tres tamaños de texto.** `--t-s` 13px (etiquetas, metadatos), `--t-m` 15px (cuerpo), `--t-l` 28px (títulos). El rango lo dan caja, peso e inversión.
- **Bordes pixel.** 2px con esquinas recortadas (cuatro sombras sin desenfoque). Botones con bisel inferior de 3px; al presionar bajan 2px.
- **Movimiento a pasos.** Animaciones con `steps()`: la placa se balancea al activarse, la placa de la ficha se voltea en 8 pasos, los sprites parpadean. Todo se apaga con `prefers-reduced-motion`.

## Tokens
| Token | Claro | Noche |
|---|---|---|
| `--ground` | `#e2e6eb` | `#0f131b` |
| `--panel` | `#f7f8fa` | `#1a202b` |
| `--panel-2` | `#eceff3` | `#222938` |
| `--ink` | `#161d29` | `#e7ecf3` |
| `--ink-2` | `#4a5466` | `#a3adbd` |
| `--line` | `#161d29` | `#05070b` |
| `--shell` (barra superior) | `#1b2236` | `#0a0d14` |
| `--danger` | `#c3323b` | `#c43a42` |
| `--ok` | `#3d8a29` | `#6cbf4a` |
| `--focus` | `#e3aa2b` | `#e3aa2b` |

Colores de placa (`src/lib/pets.ts → TAGS`, cada uno con `fill / ink / shine`): rojo `#d9454b`, cobalto `#3a6fd8`, oro `#e3aa2b`, lima `#79bf3f`, violeta `#8a5bd6`, turquesa `#1ea5a6`, rosa `#e2629c`, naranja `#e8792f`. La pantalla activa expone `--tag`, `--tag-ink`, `--tag-shine` de la mascota.

## Tipografía
- **DotGothic16**: cuerpo y títulos. Se eligió por números inequívocos (5/S/8), crítico en dosis y fechas.
- **Silkscreen**: etiquetas, botones, nombre grabado en la placa, navegación. Siempre en mayúsculas.

## Componentes
- `Tag`: placa con agujero y nombre grabado (`text-shadow` con `--tag-shine`).
- `PetSprite`: sprites 16×16 del dataset CC0 `Angais/pixel-art-atlas-1.4m` (84 en `public/sprites/pets.png`, 8–12 por especie; subir el `?v=` de `ATLAS` en PetSprite.tsx al regenerarlo). Para cambiar la selección: editar `tools/pets.json` y regenerar con `python3 -P ~/ecos-elementales/tools/pixel_atlas.py exportar ~/datos-pixel-atlas/crudo tools/pets.json public/sprites/pets.png src/ui/petmap.ts`. `pet.coat` guarda la clave (`dog-3`).
- `Icon`: set propio 9×9 de un color (`src/ui/Icon.tsx`). No usar emoji ni librerías de iconos.
- `Sheet`: `<dialog>` nativo; en móvil sube desde abajo.
- `Segmented`, `chip`, `table` (en móvil se apila), `agenda-row`, `check-row`, `meter`, `week`.

## Firma
El llavero en la barra superior (cambiar de mascota) y **voltear la placa** en Ficha vet: frente con retrato, dorso con alergias, condiciones, medicación, chip y vet. Debajo, la ficha imprimible (estilos `@media print`).
