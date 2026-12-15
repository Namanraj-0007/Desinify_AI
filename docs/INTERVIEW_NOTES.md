# Desinify AI: interview notes

## 30-second overview

Desinify AI is a full-stack Figma-to-React workspace. A signed-in user connects a Figma personal access token, imports a design file, reviews its frames and design details, and generates editable React code. They can preview and revise generated files, keep generation versions, and export a project archive.

## Workflow

1. **Open the app:** Vite serves the React 18 and TypeScript frontend. React Router lazy-loads pages; protected workspace routes require a session.
2. **Sign in:** Users can sign up or log in with email and password, or use configured Google/Discord OAuth. The backend hashes passwords, issues a signed JWT, and the frontend stores the session token.
3. **Connect Figma:** The user submits a personal access token. The API validates it with Figma and stores it for that user.
4. **Import a file:** The frontend sends a Figma URL to the authenticated FastAPI route. The backend extracts its file key and optional node ID, fetches the Figma JSON, parses its hierarchy and design details, and saves the import.
5. **Inspect the design:** The workspace reads saved project data and presents frames, components, images, colors, typography, and related layout details.
6. **Generate code:** The selected project and frame IDs feed component detection and prompt construction. The service calls Gemini when a Gemini key is set; otherwise it uses OpenAI when available. It parses and validates the returned files and has a template fallback if generation fails. The streaming endpoint emits generation events to the client.
7. **Edit and keep versions:** Generated files can be previewed in the frontend editor and saved as a new generation version. The API also exposes history, regenerate, proposal, and optimization flows.
8. **Export:** The backend packages project files into ZIP or TAR downloads.

## Architecture and stack

- **Frontend:** React, TypeScript, Vite, React Router, Axios, Framer Motion. The code-generation screen uses Monaco and Sandpack for editing and preview; Three.js powers visual scenes.
- **Backend:** Python, FastAPI, Pydantic, Uvicorn. Routers handle HTTP; services contain Figma, parsing, AI, auth, persistence, and archive logic.
- **Storage:** MongoDB via Motor. The startup health check enables an in-memory fallback if MongoDB is unavailable; fallback data is temporary.
- **External services:** Figma REST API; Gemini and OpenAI generation APIs; optional Google and Discord OAuth.
- **Auth:** Password hashes are stored instead of raw passwords. JWT bearer tokens protect workspace requests. Figma token storage is associated with the user.

## Useful code map

- `frontend/src/App.tsx` — routes, lazy loading, auth provider, protected pages.
- `frontend/src/context/AuthContext.tsx` — session state and token persistence.
- `frontend/src/services/api.ts` — API base URL, bearer header, and response errors.
- `frontend/src/pages/` — landing, auth, dashboard, project, and code-generation screens.
- `backend/app/main.py` — FastAPI app, middleware, startup checks, and router registration.
- `backend/app/routers/` — auth, Figma, project, OAuth, and code-generation endpoints.
- `backend/app/services/figma_service.py` — Figma API access and URL handling.
- `backend/app/services/design_parser.py` — Figma JSON to app-friendly tree and design tokens.
- `backend/app/services/ai_prompt_builder.py` — prompt and design-context construction.
- `backend/app/services/ai_code_generator.py` — Gemini/OpenAI calls, retries, and streaming.
- `backend/app/services/code_generation_service.py` — generation pipeline, file validation, optimization, and export preparation.
- `backend/app/services/mongo.py` — MongoDB access and in-memory fallback.
- `backend/app/services/auth_service.py` — credentials, password verification, and session issuance.

## Interview talking points

- **Why parse before prompting?** A structured representation of frames and design tokens gives the generator useful context and separates Figma API handling from prompt construction.
- **How are providers selected?** Gemini is preferred when its key is configured; OpenAI is the alternative when Gemini is not configured and an OpenAI key is available.
- **How does the UI stay responsive?** Routes are lazy-loaded, and code generation has a streaming API for incremental status/output.
- **How are files handled safely?** Generated files are validated, and editor saves reject unsafe paths, duplicate paths, and payloads over the size limit before saving a new version.
- **What is the database fallback tradeoff?** It lets the app start without MongoDB for local development, but in-memory writes disappear when the process stops.
- **What would you improve next?** Add stronger integration coverage for the full import-to-export flow, document OAuth setup and deployment clearly, and review storage/encryption and retention for Figma credentials.

## Be precise in the interview

Describe this as an AI-assisted first pass that a developer can inspect and edit, rather than claiming production-ready output or zero-refactor conversion. Generation quality depends on the Figma data and configured model. Also distinguish the documented in-memory fallback from durable MongoDB storage.

## Local run

Start the backend from `backend/` with `uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`, then start the frontend from `frontend/` with `npm run dev`. Configure the backend from `backend/.env.example` and frontend API URL from `frontend/.env.example`.
