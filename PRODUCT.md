# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Público general: cualquier tutor de mascotas (perro, gato, ave, conejo, pez y otros) que quiere llevar en un solo lugar el cuidado diario y la salud de sus animales. Uso principal desde el móvil, en casa o en la sala de espera del veterinario.

## Product Purpose
Fénix es la libreta de cuidado de la mascota: rutina diaria, salud, vacunas, medicamentos, peso, documentos del veterinario y un asistente de IA para dudas generales. Éxito: el tutor abre la app cada día para marcar la rutina y, cuando va al vet, tiene todo a mano (ficha imprimible, documentos, historial).

## Positioning
Cuidado de mascotas con estética 8-bit: la seriedad de un carnet veterinario con el cariño de un videojuego clásico. La mascota es un personaje pixel propio del tutor, no una foto ni un personaje de terceros.

## Operating Context
- Móvil primero; también escritorio.
- Momentos clave: rutina diaria (comida, agua, paseo, medicina), registro tras visita al vet, consulta de próximas vacunas/desparasitaciones, preparación de consulta (ficha imprimible).
- Documentos que el vet entrega: recetas, resultados de laboratorio, carnet de vacunas, facturas (PDF o foto).

## Capabilities and Constraints
- Stack existente: React 18 + Vite + TypeScript, Express + better-sqlite3, Docker (`fenix-web`) tras Caddy en fenix.pako.lol. Sesiones por header `x-session-id`.
- Datos reales en producción (volumen `fenix_fenix_data`): deben conservarse en cualquier migración.
- Asistente IA (DeepSeek vía OpenCode): orientativo, nunca diagnostica ni receta; siempre remite al veterinario ante síntomas.
- Funciones v1: mascotas, rutina diaria con racha, salud y vacunas, medicamentos con registro de dosis, peso con gráfica, documentos (subir/ver), ficha imprimible para el vet, alimentación, chat IA.
- Avatares: sprites pixel originales (sin Pokémon ni personajes de terceros).

## Brand Commitments
- Nombre: Fénix.
- Estética 8-bit / pixel art obligatoria (pedida explícitamente por el dueño), pero con acabado profesional.
- Idioma: español. Tono cálido, claro, sin emojis.
- Aviso permanente: no sustituye atención veterinaria.

## Evidence on Hand
Sin testimonios, clientes ni métricas. No inventar cifras de usuarios ni avales veterinarios.

## Product Principles
1. La salud primero: lo urgente (vacuna vencida, dosis pendiente) se ve antes que lo decorativo.
2. El juego está al servicio del cuidado: rachas y personajes motivan la rutina, nunca la sustituyen.
3. Todo lo que el vet pueda pedir, a dos toques.
4. Honestidad clínica: la app organiza, no diagnostica.
