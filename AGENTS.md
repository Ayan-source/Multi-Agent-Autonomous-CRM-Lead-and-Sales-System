# Project conventions

- Use the standard Express backend layout requested by the user: `routes/`, `controllers/`, `services/`, and `middleware/` under `backend/src/`.
- Route files only register paths, HTTP methods, middleware, and controller handlers.
- Controllers handle HTTP input/output and call services. Put Prisma queries and reusable business logic in services.
- Keep input validation in `validators/` and shared HTTP helpers in `utils/`.
- `app.ts` wires routes and middleware; `server.ts` starts the server. Prisma models remain in `backend/prisma/schema.prisma`.
- Update task commands and source references when moving files. Keep `progress.md` brief.
- Preserve the user's review checkpoints and mark deferred live/browser checks pending. Commit each completed mini task when Git writes are available; the user pushes manually.
