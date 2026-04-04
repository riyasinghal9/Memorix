# Flashcard Startup App (iOS + Android) — React Native (Expo) + Node Backend

This repo contains a cross‑platform mobile app inspired by Anki/Revisable (spaced repetition, flashcards), with a creator-first UX and subscription-gated decks.

## Structure

- `apps/mobile`: React Native app (Expo, TypeScript)
- `apps/backend`: API server (Node, TypeScript, Fastify) + Prisma schema
- `packages/shared`: shared TypeScript types (API DTOs, domain types)

## Local dev (high level)

1. Install dependencies (requires internet):
   - `npm install`
2. Backend:
   - Configure database URL (Postgres recommended) via `apps/backend/.env`
   - Run migrations: `npm run db:migrate -w apps/backend`
   - Start API: `npm run dev -w apps/backend`
3. Mobile:
   - Start Expo: `npm run dev -w apps/mobile`

## MVP goals

- Auth + sync
- Decks (subscription-gated) + cards (text + image + audio)
- Study session with SM-5 scheduling (Again/Hard/Good/Easy)
- Offline-friendly caching (even if primary mode is online)

## Dual ID System

This app implements a dual ID system for flashcards and decks:
- **Public ID**: Stable identifier shown to users (never changes)
- **Internal ID**: Used for database operations (flexible for internal use)

**Documentation:**
- [📚 Implementation Summary](./IMPLEMENTATION_SUMMARY.md) - Quick overview of changes
- [📖 Dual ID System Guide](./DUAL_ID_SYSTEM.md) - Complete technical documentation
- [🎨 Visual Guide](./DUAL_ID_VISUAL_GUIDE.md) - Diagrams and visual explanations
- [✅ Testing Guide](./TESTING_DUAL_ID.md) - How to test and verify the system

**Key Benefits:**
- User-facing IDs remain stable across edits
- Internal database can be optimized without breaking user references
- Enables advanced features like version tracking and audit trails

