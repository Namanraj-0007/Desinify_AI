# Backend

The backend is a FastAPI service. It handles account sessions, Figma imports, design parsing, code generation, generation history, and project exports. The frontend calls routes under `/api`.

## Run locally

From this directory, create and activate a Python 3.11+ virtual environment, install `requirements.txt`, and copy `.env.example` to `.env`. Set a strong `JWT_SECRET`, a MongoDB URI, and an AI provider key. OAuth credentials are only needed for the corresponding sign-in provider. Start the service with:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open `/docs` on the local server to inspect the registered routes. MongoDB is used for persistent accounts, Figma imports, tokens, and generation history. When its startup health check fails, the app enables an in-memory fallback; data written in that mode is temporary.

## Request flow

1. FastAPI validates request bodies with Pydantic and protects workspace routes with a bearer JWT.
2. The Figma routes use a saved or supplied personal access token to fetch file data. `design_parser.py` extracts the node tree, frames, components, images, and design tokens; the import is stored for the signed-in user.
3. Code generation builds a prompt from the selected design data and calls Gemini when configured, otherwise OpenAI. It parses and validates returned files, with a template fallback when generation fails.
4. Generated versions can be listed, saved, regenerated, streamed, optimized, and exported as ZIP or TAR archives.

See the root [README](../README.md) for the full project overview, setup, API routes, and interview notes.
