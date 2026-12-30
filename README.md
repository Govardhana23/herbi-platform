# Herbi — Plant Structural Intelligence Platform

Herbi turns a single plant photo into structural, health and growth intelligence:
segmentation → skeleton extraction → mathematical graph → PSSI health score →
species identification → interactive dashboards, digital twin, stress propagation,
growth simulation, timeline, reports and an AI plant assistant grounded in live data.

<p>
  <img alt="React" src="https://img.shields.io/badge/React-19-149eca" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python%203.13-009688" />
  <img alt="YOLOv8" src="https://img.shields.io/badge/YOLOv8-ultralytics-ff6b35" />
  <img alt="License" src="https://img.shields.io/badge/deploy-Render%20Docker-46e3b7" />
</p>

**Live app:** <https://herbi-platform.onrender.com> — UI + API on one URL (Render free plan; the first
request after a period of inactivity can take 30–90 s while the instance wakes and loads PyTorch/YOLO).

## What is inside

| Area | Details |
| --- | --- |
| **Frontend** | `herbi-platform/` — React 19 + Vite 8 SPA with 14 routes: Dashboard, Live Monitor, Graph Analysis, Stress Propagation, Digital Twin 3D (three.js), Growth Simulator, AI Assistant, Health Report, Health Timeline, Environment, Community, Gamification, Global Map (Leaflet), Plant Passport |
| **Backend** | `backend/` — FastAPI service: `POST /api/process-image` (OpenCV segmentation, skimage skeleton, NetworkX graph, PSSI), `POST /api/detect` (YOLOv8), PlantNet + Gemini species ID, `/api/analysis/stress`, `/api/analysis/growth?days=N`, `/api/chat` (Groq), graphs/history/timeline/environment/camera endpoints, live WebSocket `/ws/live` |
| **State** | `backend/data/state.json` — latest graph, PSSI history and detections (writable on the host) |
| **Design** | "Verdant Observatory" dark botanical design system (`src/index.css` + `src/App.css`) with custom SVG icon set and data-driven SVG/3D visualisations |
| **Deployment** | Single Docker image: FastAPI serves both the API and the built React UI on one URL (`render.yaml` included for Render) |

## How the data flows

1. **Upload** a plant photo in **Live Monitor**.
2. `backend/cv/segment.py` isolates the plant; `backend/cv/skeleton.py` thins it to a skeleton.
3. `backend/analysis/graph.py` converts the skeleton into a weighted node/edge graph and computes **PSSI** (Plant Structural Stability Index).
4. `backend/ml/classifier.py` identifies the species via **PlantNet** (fallback: **Gemini Vision**) and detects objects with **YOLOv8**.
5. The result is stored in `backend/data/state.json`; every page (dashboard, graph inspector, stress propagation, digital twin, growth forecast, timeline, report, assistant) recomputes from that live state.

## Environment variables

Copy `backend/.env.example` to `backend/.env` for local development, or set these in your hosting dashboard:

| Variable | Used for | Required |
| --- | --- | --- |
| `GROQ_API_KEY` | AI Assistant chat completions (`/api/chat`) | Yes for chat |
| `PLANTNET_API_KEY` | Primary species identification | Recommended |
| `GEMINI_API_KEY` | Vision fallback when PlantNet is unavailable | Optional |

Optional runtime variables: `PORT` (default `8000`), `FRONTEND_DIST` (path to the built UI, default `../herbi-platform/dist`), `HERBI_RELOAD` (`0` disables the dev reloader).

## Run locally

```powershell
# Backend (http://localhost:8000)
cd backend
pip install -r requirements.txt
pip install --no-deps ultralytics==8.4.266
.\venv\Scripts\python.exe main.py

# Frontend dev server (http://localhost:5173, proxies API calls to :8000 via src/utils/api.js)
cd herbi-platform
npm install
npm run dev
```

Production-style single service (what the Docker image runs):

```powershell
cd herbi-platform
npm run build
cd ..\backend
.\venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
# open http://localhost:8000 — UI + API on the same origin
```

Set `VITE_API_BASE_URL` at build time if the frontend should call a different API origin
(for example a separate GitHub Pages frontend pointing at the Render backend).

## Deploy on Render

The repository ships a `Dockerfile` and a `render.yaml` blueprint:

1. Open <https://render.com/deploy?repo=https://github.com/Govardhana23/herbi-platform> (or Render Dashboard → **New → Blueprint** → pick this repo).
2. Sign in with GitHub, keep the free plan, and paste values for `GROQ_API_KEY`, `GEMINI_API_KEY`, `PLANTNET_API_KEY` when prompted.
3. Apply — Render builds the Docker image and health-checks `GET /api/health`.
4. The service serves both the UI and API at `https://<service-name>.onrender.com`. The current live
   instance is deployed at <https://herbi-platform.onrender.com>.

**Free-plan caveats:** 512 MB RAM and 0.1 CPU, and the service sleeps after 15 minutes without
traffic (the first request afterwards takes roughly 30–90 s to wake up while PyTorch/YOLO load).
The free plan also uses an ephemeral filesystem, so uploads made while the instance is running are
replaced by the bundled `backend/data/state.json` seed on the next restart or sleep.
For a fast, always-on instance, upgrade the Render instance type or deploy the same Dockerfile
to a host with more memory (for example a Hugging Face Docker Space).

## API quick reference

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service + ML engines status |
| `POST` | `/api/process-image` | Full pipeline: segment → skeleton → graph → species/detection → store |
| `POST` | `/api/detect` | YOLOv8 detections + annotated image |
| `GET` | `/api/plants/graph/latest` | Latest structural graph + PSSI + species |
| `GET` | `/api/plants/history` · `/api/plants/timeline` | PSSI history and derived health timeline |
| `GET` | `/api/analysis/stress` · `/api/analysis/growth?days=N` | Stress propagation and growth forecast |
| `GET` | `/api/plants/camera/latest` | Original / segmented / skeleton frames of last processed image |
| `POST` | `/api/chat` | Groq AI assistant with live plant context |
| `WS` | `/ws/live` | Live processing broadcasts |

Interactive Swagger docs: `/docs`.

## Repository layout

```
├── Dockerfile            # multi-stage build: Vite UI + FastAPI/ML runtime
├── render.yaml           # Render Blueprint (free Docker web service, Singapore)
├── backend/              # FastAPI app, CV/skeleton/graph pipeline, ML engines, state
└── herbi-platform/       # React + Vite frontend (14 routes)
```
