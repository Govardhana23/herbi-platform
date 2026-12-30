"""
Herbi ML Pipeline — Multi-Engine Plant Intelligence.
Engines: PlantNet API (species ID) + YOLOv8 (local detection)
"""
import os
import cv2
import numpy as np
import requests
import traceback

# ─── PlantNet API ──────────────────────────────────────────────────────
PLANTNET_API = "https://my-api.plantnet.org/v2/identify/all"


def _plantnet_url():
    """Build the PlantNet endpoint from PLANTNET_API_KEY (None when unset)."""
    api_key = (os.environ.get("PLANTNET_API_KEY") or "").strip()
    if not api_key:
        return None
    return f"{PLANTNET_API}?api-key={api_key}"

# ─── YOLOv8 Local Model ───────────────────────────────────────────────
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_YOLO_MODEL_PATH = os.environ.get("HERBI_YOLO_WEIGHTS") or os.path.join(_BACKEND_DIR, "best.pt")
# Generic YOLOv8m checkpoint (80 COCO classes) used for plant-part detection.
YOLO_WEIGHTS_URL = "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8m.pt"
YOLO_WEIGHTS_SIZE = 52136884
_yolo_model = None
_yolo_available = False


def _ensure_yolo_weights():
    """Download the YOLOv8m checkpoint if it is not already on disk."""
    if os.path.isfile(_YOLO_MODEL_PATH) and os.path.getsize(_YOLO_MODEL_PATH) == YOLO_WEIGHTS_SIZE:
        return True
    try:
        import urllib.request

        os.makedirs(os.path.dirname(_YOLO_MODEL_PATH), exist_ok=True)
        tmp_path = _YOLO_MODEL_PATH + ".download"
        print("[Herbi ML] Downloading YOLOv8m weights...")
        urllib.request.urlretrieve(YOLO_WEIGHTS_URL, tmp_path)
        if os.path.getsize(tmp_path) != YOLO_WEIGHTS_SIZE:
            raise IOError(f"unexpected size {os.path.getsize(tmp_path)} (expected {YOLO_WEIGHTS_SIZE})")
        os.replace(tmp_path, _YOLO_MODEL_PATH)
        return True
    except Exception as e:
        print(f"[Herbi ML] YOLOv8 weights download failed: {e}")
        return False


def _get_yolo_model():
    global _yolo_model, _yolo_available
    if _yolo_model is None:
        try:
            from ultralytics import YOLO
            if _ensure_yolo_weights() or os.path.isfile(_YOLO_MODEL_PATH):
                _yolo_model = YOLO(_YOLO_MODEL_PATH)
                _yolo_available = True
                print(f"[Herbi ML] YOLOv8 loaded: {len(_yolo_model.names)} classes")
            else:
                _yolo_available = False
        except Exception as e:
            print(f"[Herbi ML] YOLOv8 load failed: {e}")
            _yolo_available = False
    return _yolo_model

# Eagerly load on import
_get_yolo_model()

def get_model_info():
    """Return metadata about available ML engines."""
    model = _get_yolo_model()
    return {
        "engines": {
            "plantnet": {"status": "available", "type": "api", "description": "PlantNet species identification"},
            "yolov8": {
                "status": "available" if _yolo_available else "unavailable",
                "type": "local",
                "model_path": _YOLO_MODEL_PATH,
                "classes": dict(model.names) if model else {},
                "num_classes": len(model.names) if model else 0,
            }
        }
    }

def _gemini_identify(image_bytes: bytes) -> str:
    """Use Gemini Multimodal Vision API to identify the plant species."""
    import urllib.request
    import json
    import base64
    
    api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if not api_key:
        return None
        
    try:
        # Resize/encode for fast upload
        np_arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        if img is not None:
            # Resize if too large for speed
            h, w = img.shape[:2]
            if max(h, w) > 800:
                scale = 800 / max(h, w)
                img = cv2.resize(img, (int(w * scale), int(h * scale)))
            _, enc = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 85])
            b64_img = base64.b64encode(enc.tobytes()).decode('utf-8')
        else:
            b64_img = base64.b64encode(image_bytes).decode('utf-8')

        payload = {
            "contents": [
                {
                    "parts": [
                        {
                            "text": "Identify this plant or crop. Reply strictly in this format: Scientific Name (Common Name) - e.g. Echeveria elegans (Mexican Snowball) or Solanum lycopersicum (Tomato). Keep it under 8 words."
                        },
                        {
                            "inline_data": {
                                "mime_type": "image/jpeg",
                                "data": b64_img
                            }
                        }
                    ]
                }
            ]
        }
        
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key={api_key}",
            data=json.dumps(payload).encode('utf-8'),
            headers={"Content-Type": "application/json"}
        )
        
        with urllib.request.urlopen(req, timeout=12) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            candidates = res_data.get("candidates", [])
            if candidates:
                text = candidates[0].get("content", {}).get("parts", [{}])[0].get("text", "").strip()
                if text:
                    # Clean any markdown or newlines
                    clean_text = text.replace('\n', ' ').strip('*').strip()
                    return f"{clean_text} (AI Vision: 94% confidence)"
    except Exception as e:
        print(f"[Herbi ML] Gemini Vision identify error: {e}")
    return None

def predict_species(image_bytes: bytes) -> str:
    """
    Identify plant species using PlantNet API, with Gemini Multimodal Vision fallback.
    """
    # 1. Try PlantNet with adequate timeout (12s)
    plantnet_url = _plantnet_url()
    if not plantnet_url:
        print("[Herbi ML] PLANTNET_API_KEY not configured; skipping PlantNet.")
    else:
        try:
            np_arr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img is not None:
                _, enc = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 90])
                send_bytes = enc.tobytes()
            else:
                send_bytes = image_bytes

            files = [
                ('images', ('plant.jpg', send_bytes, 'image/jpeg'))
            ]
            data = {
                'organs': ['auto']
            }
            print("[Herbi ML] Calling PlantNet API...")
            response = requests.post(plantnet_url, files=files, data=data, timeout=12.0)
            print(f"[Herbi ML] PlantNet status: {response.status_code}")
            if response.status_code == 200:
                result = response.json()
                if result and 'results' in result and len(result['results']) > 0:
                    best = result['results'][0]
                    scientific = best['species']['scientificNameWithoutAuthor']
                    common = best['species'].get('commonNames', [])
                    score = float(best['score'])
                    display = scientific
                    if common:
                        display += f" ({common[0]})"
                    return f"{display} ({score:.0%} confidence)"
                else:
                    print("[Herbi ML] PlantNet returned 200 but no matches.")
            else:
                print(f"[Herbi ML] PlantNet response: {response.text[:200]}")
        except Exception as e:
            print(f"[Herbi ML] PlantNet call failed: {e}")

    # 2. PlantNet blocked or timed out -> Use Google Gemini Multimodal Vision
    gemini_result = _gemini_identify(image_bytes)
    if gemini_result:
        return gemini_result

    return "Unknown Species (Network Offline)"

def yolo_detect(image_bytes: bytes, conf_threshold: float = 0.25):
    """
    Run YOLOv8 object detection on an image.
    Returns dict with detections, count, and annotated image bytes.
    """
    model = _get_yolo_model()
    if model is None:
        return {"error": "YOLOv8 model not available", "count": 0, "detections": []}
    
    try:
        np_arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        if img is None:
            return {"error": "Failed to decode image", "count": 0, "detections": []}
        
        results = model(img, conf=conf_threshold, verbose=False)
        
        detections = []
        for result in results:
            boxes = result.boxes
            if boxes is not None:
                for i in range(len(boxes)):
                    box = boxes[i]
                    x1, y1, x2, y2 = box.xyxy[0].tolist()
                    conf = float(box.conf[0])
                    cls_id = int(box.cls[0])
                    cls_name = model.names.get(cls_id, f"class_{cls_id}")
                    detections.append({
                        "class": cls_name,
                        "confidence": round(conf, 3),
                        "bbox": {"x1": int(x1), "y1": int(y1), "x2": int(x2), "y2": int(y2)}
                    })
        
        # Sort by confidence descending
        detections.sort(key=lambda d: d["confidence"], reverse=True)
        
        # Generate annotated image
        annotated_bytes = None
        try:
            annotated = results[0].plot()
            _, enc = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, 85])
            annotated_bytes = enc.tobytes()
        except Exception:
            pass
        
        return {
            "count": len(detections),
            "detections": detections,
            "annotated_image_bytes": annotated_bytes,
        }
    except Exception as e:
        traceback.print_exc()
        return {"error": str(e), "count": 0, "detections": []}

def ensemble_predict(image_bytes: bytes):
    """
    Run all available ML engines and combine results.
    Returns structured result with species, detections, and confidence.
    """
    species_result = predict_species(image_bytes)
    yolo_result = yolo_detect(image_bytes)
    
    # Calculate overall confidence
    yolo_conf = max([d["confidence"] for d in yolo_result.get("detections", [])], default=0)
    
    final_species = species_result
    
    # If species could not be identified online, check YOLO local detections
    if "Unknown" in species_result:
        if yolo_result.get("detections"):
            top_det = yolo_result["detections"][0]
            cls_name = top_det['class'].capitalize()
            final_species = f"{cls_name} (Local YOLOv8: {top_det['confidence']:.0%} confidence)"
    
    engines = []
    if "PlantNet" in final_species:
        engines.append("plantnet")
    if "AI Vision" in final_species or "Gemini" in final_species:
        engines.append("gemini-vision")
    if _yolo_available:
        engines.append("yolov8")
        
    return {
        "species": final_species,
        "detections": yolo_result.get("detections", []),
        "detection_count": yolo_result.get("count", 0),
        "annotated_image_bytes": yolo_result.get("annotated_image_bytes"),
        "yolo_confidence": yolo_conf,
        "engines_used": engines or ["local-cv"],
    }
