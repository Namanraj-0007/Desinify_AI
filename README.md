# Desinify AI

<div align="center">
  <img src="docs/media/readme-cover.svg" alt="Desinify AI — design in, code out. A visual handoff from Figma to React." width="100%" />
</div>

<div align="center">

### A considered first step from design to code.

Bring Figma into your workspace. Explore the structure. Generate a React starting point you can make your own.

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=111827)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)

<br />

[**Explore the product ↓**](#inside-the-workspace) &nbsp; · &nbsp; [**Watch the walkthrough ▶**](#workflow-walkthrough) &nbsp; · &nbsp; [**Run it locally ⚙**](#run-locally)

</div>

---

## Inside the workspace

Desinify AI helps move the first pass of a design handoff into code. Connect Figma, inspect the design details, and carry a generated component into your own codebase.

<table>
  <tr>
    <td width="50%" valign="top"><h3>⌘ &nbsp; Read the design</h3><p>Bring in a Figma file and explore frames, components, images, colors, and type styles together.</p></td>
    <td width="50%" valign="top"><h3>▤ &nbsp; Keep the work together</h3><p>Save imports and workspace projects, then return to the frame and tokens when you need them.</p></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><h3>⌁ &nbsp; Start from React</h3><p>Generate code from selected frames, inspect the files, preview the result, and refine the output.</p></td>
    <td width="50%" valign="top"><h3>⇩ &nbsp; Take it with you</h3><p>Revisit earlier generations and export a project archive as ZIP or TAR.</p></td>
  </tr>
</table>

<p align="center"><sub>Email and password sign-in · Google OAuth · Discord OAuth · Gemini or OpenAI generation</sub></p>

The AI service supports Gemini and OpenAI. Gemini is used when a Gemini API key is configured; OpenAI is used when a Gemini key is not configured and an OpenAI key is available.

## A look inside

Screens below are captured from the current app in a local browser.

<table>
  <tr>
    <td width="50%"><img src="docs/media/screenshots/landing.png" alt="Desinify AI landing page showing the design-to-code workspace preview" /><br /><sub>Landing page · design handoff overview</sub></td>
    <td width="50%"><img src="docs/media/screenshots/workflow.png" alt="Desinify AI landing page describing the Figma import and code workflow" /><br /><sub>Workflow · connect, inspect, and generate</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/screenshots/docs.png" alt="Desinify AI documentation page with getting started and Figma guides" /><br /><sub>Documentation · setup and product guides</sub></td>
    <td width="50%"><img src="docs/media/screenshots/signup.png" alt="Desinify AI account sign-up page" /><br /><sub>Account access · sign up to open the studio</sub></td>
  </tr>
</table>

## Workflow walkthrough

The walkthrough follows the public app journey from the landing page to the getting-started guides and account entry point. Importing a private Figma file and generating code require your own account, Figma token, and configured AI provider key.

<div align="center">
  <video src="docs/media/workflow-walkthrough.mp4" controls width="100%" aria-label="Desinify AI product walkthrough"></video>
  <br />
  <a href="docs/media/workflow-walkthrough.mp4">Open or download the walkthrough video</a>
</div>

## The handoff, step by step

<table>
  <tr>
    <td align="center"><strong>01 · CONNECT</strong><br /><sub>Save your Figma token</sub></td>
    <td align="center"><strong>02 · IMPORT</strong><br /><sub>Paste a file URL or key</sub></td>
    <td align="center"><strong>03 · INSPECT</strong><br /><sub>Browse frames and tokens</sub></td>
    <td align="center"><strong>04 · GENERATE</strong><br /><sub>Create a React first pass</sub></td>
    <td align="center"><strong>05 · REFINE</strong><br /><sub>Preview and export</sub></td>
  </tr>
</table>

## Tech stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| UI and preview | Framer Motion, React Three Fiber, Sandpack, Monaco Editor |
| Backend | Python 3.11+, FastAPI, Pydantic |
| Integrations | Figma REST API, Gemini API, OpenAI API |
| Data and sessions | MongoDB with Motor, JWT authentication, Google and Discord OAuth |

## Run locally

### Requirements

- Node.js 18 or later and npm
- Python 3.11 or later
- MongoDB for persistent storage (the backend can start in fallback mode when MongoDB is unavailable)
- A Figma personal access token and an AI provider key to use import and generation features

### 1. Configure the backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set `MONGODB_URI`, a strong `JWT_SECRET`, and either `GEMINI_API_KEY` or `OPENAI_API_KEY`. OAuth credentials are optional unless you want to enable those sign-in providers. The backend reads the environment file from `backend/.env`.

Start the API:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The interactive API reference is available at [http://localhost:8000/docs](http://localhost:8000/docs).

### 2. Configure the frontend

In a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The Vite app runs at [http://localhost:5073](http://localhost:5073). The example frontend environment file points to `http://localhost:8000/api`.

### macOS and Linux

Create the Python environment with `python3 -m venv .venv`, activate it with `source .venv/bin/activate`, install the backend requirements, and copy the example environment file with `cp .env.example .env`. For the frontend, use `cp .env.example .env` in `frontend/`, then run `npm install` and `npm run dev`.

## Configuration

See [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example) for the supported settings. Common backend values include:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign session tokens; replace the example value |
| `GEMINI_API_KEY` | Gemini generation provider key |
| `GEMINI_MODEL` | Gemini model name; defaults to `gemini-flash-latest` |
| `OPENAI_API_KEY` | Optional OpenAI provider key |
| `OPENAI_MODEL` | OpenAI model name; defaults to `gpt-4o` |
| `FIGMA_ACCESS_TOKEN` | Optional server-side Figma token; users can connect their own token in the app |
| `CORS_ORIGINS` | Comma-separated frontend origins allowed by the API |

Keep `.env` files and API keys private. The repository ignores local environment files.

## API

The FastAPI routes are mounted under `/api`.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Create an account |
| `POST` | `/api/auth/login` | Sign in with email and password |
| `GET` | `/api/auth/google/start` | Start Google sign-in |
| `GET` | `/api/auth/discord/start` | Start Discord sign-in |
| `POST` | `/api/figma/import` | Import a Figma file |
| `GET` | `/api/figma/projects` | List saved Figma imports |
| `GET` | `/api/figma/projects/{project_id}` | Read an imported file's design details |
| `POST` | `/api/codegen/generate` | Generate code for a project |
| `POST` | `/api/codegen/generate-stream` | Stream code-generation events |
| `GET` | `/api/codegen/history/{project_id}` | Read generation history |
| `POST` | `/api/codegen/export-zip` | Download a ZIP archive |
| `POST` | `/api/codegen/export-tar` | Download a TAR archive |

## Repository layout

```text
backend/   FastAPI application, integrations, and tests
frontend/  React application and Vite configuration
docs/media/README screenshots and walkthrough video
```

## Contributing

Issues and pull requests are welcome. For a useful bug report, include the route or workflow, steps to reproduce, and any relevant console or API error with secrets removed.
