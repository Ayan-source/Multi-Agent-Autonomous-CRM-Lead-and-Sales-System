# Project conventions

- Use the standard Express backend layout requested by the user: `routes/`, `controllers/`, `services/`, and `middleware/` under `backend/src/`.
- Route files only register paths, HTTP methods, middleware, and controller handlers.
- Controllers handle HTTP input/output and call services. Put Prisma queries and reusable business logic in services.
- Keep input validation in `validators/` and shared HTTP helpers in `utils/`.
- `app.ts` wires routes and middleware; `server.ts` starts the server. Prisma models remain in `backend/prisma/schema.prisma`.
- Update task commands and source references when moving files. Keep `progress.md` brief.
- Preserve the user's review checkpoints and mark deferred live/browser checks pending. The user has deferred Git operations and GitHub commands until they ask; do not stop implementation for Git access.
- Mock Hunter/Groq in automated tests. Make live provider requests for verification only when the user explicitly requests them; the user is conserving a free-plan allowance.
- Current authorization: the user explicitly authorized continuing the full project sequentially, including LangGraph, with user verification left pending in `docs/TASKS.md`. Use mocked providers. Keep updating task status. Provide GitHub commands after G01 as requested; do not push automatically.
- If a required non-Git command is blocked, stop, provide its exact command, and wait for the user's result. This includes installs, migrations, and Docker.
- Derive ownership from the authenticated user and scope saved results, cache lookups, and CRM writes to that user. Never trust owner IDs supplied in a request body.
