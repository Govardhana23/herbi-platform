from fastapi import FastAPI, UploadFile, File, BackgroundTasks, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
import asyncio
import base64
import time
import uuid
import os
import json
from pydantic import BaseModel

from dotenv import load_dotenv

# Try to load existing .env file overrides
load_dotenv(override=True)

class ChatMessage(BaseModel):
    message: str
    history: list = []

from cv.segment import segment_plant
from cv.skeleton import get_skeleton
from analysis.graph import build_graph_from_skeleton
from analysis.insights import compute_stress_propagation, compute_growth_forecast
from db.store import store
from ml.classifier import predict_species, yolo_detect, ensemble_predict, get_model_info

app = FastAPI(title="Herbi Real-Time Plant Intelligence API")

class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)
    async def broadcast(self, data: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(data)
            except:
                pass

manager = ConnectionManager()

# Setup CORS to allow React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# Compress the single-page bundle and JSON responses for faster public loads
app.add_middleware(GZipMiddleware, minimum_size=800)

from typing import Any, Dict

# Store recent image in memory for /latest endpoint
latest_processed_state: Dict[str, Any] = {
    "original": None,
    "segmented": None,
    "skeleton": None,
    "last_updated": None
}

# Built frontend bundle (served by the same service in production)
FRONTEND_DIST = os.path.abspath(
    os.environ.get(
        "FRONTEND_DIST",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "herbi-platform", "dist"),
    )
)

@app.get("/")
async def read_root():
    index_file = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.isfile(index_file):
        return FileResponse(index_file)
    return {"status": "ok", "message": "Herbi API is running"}

if os.path.isdir(os.path.join(FRONTEND_DIST, "assets")):
    app.mount("/assets", StaticFiles(directory=os.path.join(FRONTEND_DIST, "assets")), name="assets")

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "engines": get_model_info(), "connections": len(manager.active_connections)}

@app.get("/api/model/info")
async def model_info():
    return get_model_info()

@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            # Echo back acknowledgment
            await websocket.send_json({"type": "ack", "message": "connected"})
    except WebSocketDisconnect:
        manager.disconnect(websocket)

@app.get("/api/plants")
async def get_plants():
    """Returns the list of monitored plants"""
    return {"plants": store.get_all_plants()}

@app.get("/api/plants/history")
async def get_history():
    """Returns the time-series PSSI history"""
    return {"history": store.get_plant_history()}

@app.get("/api/plants/timeline")
async def get_timeline():
    """Returns the specific event timeline for plants"""
    return {"timeline": store.get_health_timeline()}

@app.get("/api/analysis/stress")
def get_stress_propagation():
    """Compute stress propagation from the current plant graph, history and sensors."""
    return compute_stress_propagation(
        store.get_latest_graph(),
        store.get_environment_data(),
        store.get_plant_history(),
    )


@app.get("/api/analysis/growth")
def get_growth_forecast(days: int = Query(7, ge=1, le=90)):
    """Project plant health and growth from measured graph, PSSI history and sensors."""
    return compute_growth_forecast(
        store.get_latest_graph(),
        store.get_plant_history(),
        store.get_environment_data(),
        days,
    )

@app.get("/api/community/users")
def get_users():
    """Returns the leaderboard users"""
    return {"users": store.get_users()}

@app.get("/api/gamification/badges")
def get_badges():
    """Returns the gamification badges"""
    return {"badges": store.get_badges()}

@app.get("/api/environment")
def get_environment():
    """Returns the environment sensor history"""
    return {"environment": store.get_environment_data()}

@app.get("/api/plants/care")
def get_care():
    """Returns the latest required interventions"""
    return {"care_recommendations": store.get_care_recommendations()}

@app.get("/api/plants/graph/latest")
def get_latest_graph():
    """Returns the latest NetworkX-extracted structural graph"""
    return store.get_latest_graph()

@app.get("/api/plants/camera/latest")
def get_latest_camera():
    """Returns base64 encoded images of the latest processed frame"""
    if latest_processed_state["original"] is None:
        return {"error": "No images processed yet."}
        
    return {
        "original": latest_processed_state["original"],
        "segmented": latest_processed_state["segmented"],
        "skeleton": latest_processed_state["skeleton"],
        "timestamp": latest_processed_state["last_updated"]
    }

@app.post("/api/process-image")
async def process_live_image(file: UploadFile = File(...)):
    """
    Ingests a raw plant image, runs segmentation, skeletonization, 
    extracts the graph, identifies species via ML, and updates the DB state.
    """
    try:
        image_bytes = await file.read()
        
        # 1. Segment the plant from the background
        segmented_jpg, binary_mask, shape, seg_conf = segment_plant(image_bytes)
        
        # 2. Extract Skeleton
        skeleton_bool, skeleton_jpg = get_skeleton(binary_mask)
        
        # 3. Extract Mathematical Graph
        # Ensure skimage skeleton is in the format expected by our graph builder
        graph_data = build_graph_from_skeleton(skeleton_bool, target_width=600, target_height=450)
        
        # 4. ML Species Identification
        ml_result = ensemble_predict(image_bytes)
        graph_data["species"] = ml_result["species"]
        graph_data["timestamp"] = time.time()

        # 5. Save state
        store.save_graph(graph_data)
        store.update_pssi_history(graph_data["pssi"])
        if ml_result.get("detections"):
            store.save_detection({"detections": ml_result["detections"], "count": ml_result.get("detection_count", 0)})
        
        b64_orig = base64.b64encode(image_bytes).decode('utf-8')
        b64_seg = base64.b64encode(segmented_jpg).decode('utf-8')
        b64_skel = base64.b64encode(skeleton_jpg).decode('utf-8')
        
        latest_processed_state["original"] = f"data:image/jpeg;base64,{b64_orig}"
        latest_processed_state["segmented"] = f"data:image/jpeg;base64,{b64_seg}"
        latest_processed_state["skeleton"] = f"data:image/jpeg;base64,{b64_skel}"
        latest_processed_state["last_updated"] = time.time()
        
        response_data = {
            "status": "success",
            "message": "Image processed successfully",
            "graph": graph_data,
            "pssi": graph_data["pssi"],
            "species": ml_result["species"],
            "segmented": f"data:image/jpeg;base64,{b64_seg}",
            "skeleton": f"data:image/jpeg;base64,{b64_skel}",
            "detections": ml_result.get("detections", []),
            "segmentation_confidence": seg_conf
        }
        
        # Broadcast results
        await manager.broadcast({"type": "process-result", "data": response_data})
        
        return response_data
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.post("/api/detect")
async def detect_objects(file: UploadFile = File(...)):
    """
    Run YOLOv8 object detection on an uploaded image.
    Returns bounding boxes, class names, confidences, and an annotated image.
    """
    try:
        image_bytes = await file.read()
        result = yolo_detect(image_bytes)
        
        response = {
            "status": "success",
            "count": result["count"],
            "detections": result["detections"],
        }
        
        # Include annotated image as base64 if available
        if result.get("annotated_image_bytes"):
            b64_annotated = base64.b64encode(result["annotated_image_bytes"]).decode('utf-8')
            response["annotated_image"] = f"data:image/jpeg;base64,{b64_annotated}"
        
        if result.get("error"):
            response["warning"] = result["error"]
            
        return response
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
# Ordered by preference; first working model wins.
GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]


def _call_groq(api_key: str, messages: list) -> dict:
    """Call Groq's OpenAI-compatible chat completions API (sync, run in a thread)."""
    import requests

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    last_error = None
    for model_name in GROQ_MODELS:
        payload = {
            "model": model_name,
            "messages": messages,
            "temperature": 0.6,
            "max_tokens": 1024,
        }
        if model_name.startswith("openai/gpt-oss"):
            payload["reasoning_effort"] = "low"

        try:
            resp = requests.post(GROQ_API_URL, headers=headers, json=payload, timeout=30)
        except Exception as e:
            last_error = f"Request failed: {e}"
            print(f"[Herbi AI] {model_name}: {last_error}")
            continue

        if resp.status_code == 200:
            data = resp.json()
            choices = data.get("choices") or []
            content = (choices[0].get("message", {}).get("content") if choices else "") or ""
            content = content.strip()
            if content:
                return {
                    "response": content,
                    "confidence": 0.95,
                    "model": data.get("model", model_name),
                }
            last_error = f"{model_name} returned an empty response"
            continue

        detail = resp.text[:300]
        print(f"[Herbi AI] {model_name} failed ({resp.status_code}): {detail}")
        if resp.status_code in (401, 403):
            raise RuntimeError("Invalid Groq API key (check GROQ_API_KEY in backend/.env)")
        if resp.status_code == 429:
            last_error = "Groq rate limit reached — please try again in a moment"
        elif resp.status_code == 404:
            last_error = f"Model {model_name} is not available on Groq"
        else:
            last_error = f"Groq API error {resp.status_code}: {detail}"
    raise RuntimeError(last_error or "No Groq model available")


@app.post("/api/chat")
async def chat_endpoint(chat: ChatMessage):
    """Real AI chatbot powered by Groq with live plant context."""
    load_dotenv(
        os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"),
        override=True,
    )
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        return JSONResponse(
            status_code=503,
            content={"error": "GROQ_API_KEY is missing. Add it to backend/.env and restart the backend."},
        )

    try:
        # ── Live plant context ──────────────────────────────────────────
        latest_graph = store.get_latest_graph()
        pssi_history = store.get_plant_history()
        environment = store.get_environment_data()

        species = latest_graph.get("species", "Unknown") if isinstance(latest_graph, dict) else "Unknown"
        pssi = latest_graph.get("pssi", "N/A") if isinstance(latest_graph, dict) else "N/A"
        if isinstance(pssi_history, list) and pssi_history:
            recent_history = json.dumps(pssi_history[-5:], default=str)
        else:
            recent_history = "No history data"

        if isinstance(environment, dict) and environment:
            env_parts = []
            for key, values in environment.items():
                if isinstance(values, list) and values:
                    env_parts.append(f"{key} (last {min(5, len(values))} readings): {values[-5:]}")
            recent_env = "; ".join(env_parts) if env_parts else json.dumps(environment, default=str)
        elif isinstance(environment, list) and environment:
            recent_env = json.dumps(environment[-3:], default=str)
        else:
            recent_env = "No environment data"

        system_prompt = f"""You are Herbi AI, an expert plant health assistant inside the Herbi plant intelligence platform.

Real-time data from the user's plant monitoring system:
- Species: {species}
- Current PSSI (Plant Structural Stability Index, 0-1 health score): {pssi}
- Recent PSSI history: {recent_history}
- Recent environment sensor data: {recent_env}

Guidelines:
- Answer the user's question directly like an expert botanist and plant-care advisor.
- When live data is relevant, refer to the actual readings above. If the data is empty or says Unknown/N/A, say you don't have live readings yet and give general best-practice guidance instead of inventing numbers.
- Give specific, actionable advice (watering amounts/frequency, light, nutrients, temperature, humidity, pruning, pest/disease checks).
- If the plant's health score is low, prioritize recovery steps.
- Keep answers clear and concise (roughly under 200 words) using short paragraphs or bullet points. Use emojis sparingly."""

        messages = [{"role": "system", "content": system_prompt}]
        # Conversation history sent from the frontend (kept short + sanitized)
        for item in (chat.history or [])[-10:]:
            if not isinstance(item, dict):
                continue
            role = item.get("role")
            content = item.get("content")
            if role in ("user", "assistant") and isinstance(content, str) and content.strip():
                messages.append({"role": role, "content": content[:4000]})
        messages.append({"role": "user", "content": chat.message})

        result = await asyncio.to_thread(_call_groq, api_key, messages)
        return result
    except Exception as e:
        import traceback
        traceback.print_exc()
        return JSONResponse(status_code=502, content={"error": str(e)})

@app.get("/{full_path:path}", include_in_schema=False)
async def serve_spa(full_path: str):
    """Serve the built single-page app for non-API routes (production single-service mode)."""
    if full_path.startswith(("api/", "ws/")) or full_path in ("api", "ws"):
        return JSONResponse(status_code=404, content={"error": "Not found"})
    index_file = os.path.join(FRONTEND_DIST, "index.html")
    if os.path.isfile(index_file):
        candidate = os.path.abspath(os.path.join(FRONTEND_DIST, full_path))
        if full_path and candidate.startswith(FRONTEND_DIST + os.sep) and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(index_file)
    return JSONResponse(status_code=404, content={"error": "Not found"})

if __name__ == "__main__":
    import uvicorn

    reload_enabled = os.environ.get("HERBI_RELOAD", "1").lower() not in ("0", "false", "no")
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=reload_enabled)
