# Project conventions

- Use the standard Express backend layout requested by the user: `routes/`, `controllers/`, `services/`, and `middleware/` under `backend/src/`.
- Route files only register paths, HTTP methods, middleware, and controller handlers.
- Controllers handle HTTP input/output and call services. Put Prisma queries and reusable business logic in services.
- Keep input validation in `validators/` and shared HTTP helpers in `utils/`.
- `app.ts` wires routes and middleware; `server.ts` starts the server. Prisma models remain in `backend/prisma/schema.prisma`.
- Update task commands and source references when moving files. Keep `progress.md` brief.
- Preserve the user's review checkpoints and mark deferred live/browser checks pending. Commit each completed mini task when Git writes are available; the user pushes manually.
- Mock Hunter/Groq in automated tests. Make live provider requests for verification only when the user explicitly requests them; the user is conserving a free-plan allowance.
- Current authorization: implement sequentially through EX04, leave user verification pending in `docs/TASKS.md`, and stop after EX04 before matching/scoring or LangGraph work. Review working screens at checkpoints, not every small code change.
- If any required command is blocked, stop immediately, provide its exact command for the user to run, and wait for their result before proceeding with dependent work. This includes installs, migrations, Docker, and Git operations.
- Derive ownership from the authenticated user and scope saved results, cache lookups, and CRM writes to that user. Never trust owner IDs supplied in a request body.
