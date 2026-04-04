# Memorix

A cross-platform mobile app for spaced repetition and flashcards, with a creator-first UX and subscription-gated decks.

## Structure

- `apps/mobile` — React Native app (Expo, TypeScript)
- `apps/backend` — API server (Node, TypeScript, Fastify) + Prisma schema
- `apps/dashboard` — Web dashboard (React, Vite)
- `packages/shared` — Shared TypeScript types (API DTOs, domain types)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Backend:
   ```bash
   # Configure database URL via apps/backend/.env (see apps/backend/env.example)
   npm run db:migrate -w apps/backend
   npm run dev -w apps/backend
   ```
3. Mobile:
   ```bash
   npm run dev -w apps/mobile
   ```
4. Dashboard:
   ```bash
   npm run dev -w apps/dashboard
   ```

## Features

- Auth + sync
- Decks (subscription-gated) + cards (text + image + audio)
- Study session with SM-5 scheduling (Again/Hard/Good/Easy)
- Offline-friendly caching
- Dual ID system (stable public IDs + flexible internal IDs)

