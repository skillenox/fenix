# Stage 1: Build
FROM node:20-alpine AS builder

WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

# Stage 2: Run
FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json ./
RUN npm install --omit=dev

RUN apk del python3 make g++

COPY server.cjs db.cjs auth.cjs api.cjs ./

COPY --from=builder /app/dist ./dist

ENV PORT=3001
EXPOSE 3001

VOLUME ["/app/data"]

CMD ["node", "server.cjs"]
