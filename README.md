# fenix

Fénix: libreta de cuidado de mascotas (rutina diaria, salud, vacunas, medicamentos, peso, documentos) con estética 8-bit y un asistente de IA para dudas generales.

**En vivo:** https://fenix.pako.lol

## Stack

React + TypeScript + Vite + Tailwind · Express + better-sqlite3 · JWT · Docker

## Cómo correrlo

```bash
docker network create lokihub-website_lokicoin-net   # red externa del compose (si no existe)
cp .env.example .env     # y rellena las claves
docker compose up -d --build
```
Desarrollo del frontend: `npm install && npm run dev`. La API escucha en el puerto 3001 dentro del contenedor.

## Variables de entorno

Ver `.env.example` (solo nombres y valores de ejemplo): `JWT_SECRET`, `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`, `RESPALDO_API_KEY`, `RESPALDO_BASE_URL`, `RESPALDO_MODEL`.

## Notas

Los datos de usuarios viven en un volumen Docker (SQLite), fuera del repo.

Proyecto personal de [@skillenox](https://github.com/skillenox), parte de [pako.lol](https://pako.lol). Sin licencia explícita por ahora: todos los derechos reservados.
