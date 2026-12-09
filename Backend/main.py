from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import os

import requests

from color_engine import generate_palette
from mst_inference import N_TTA, get_service

app = FastAPI(title="Tint Vogue MST API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://tint-vogue.up.railway.app",  # ganti dengan URL FE kamu
        "*"  # atau pakai ini dulu buat testing
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"]
)


@app.get("/")
def read_root():
    return {
        "message": "Tint Vogue API is running",
        "endpoints": ["/health", "/predict"],
    }


@app.get("/health")
def health():
    service = get_service()
    return {
        "status": "ok",
        "model": "V7 EfficientNet-B0",
        "device": str(service.device),
        "tta": N_TTA,
    }

@app.get("/search")
def search_photos(query: str):
    key = os.getenv("UNSPLASH_ACCESS_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="UNSPLASH_ACCESS_KEY not configured")
    response = requests.get(
        "https://api.unsplash.com/search/photos",
        params={"query": query, "client_id": key},
        timeout=10,
    )
    if response.status_code == 200:
        return response.json()
    else:
        return {"message": "Error fetching photos from Unsplash."}


@app.post("/predict")
async def predict(image: UploadFile = File(...)):
    if not image.filename:
        raise HTTPException(status_code=400, detail="Empty filename")

    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    try:
        payload = await image.read()
        service = get_service()
        result = service.predict_from_bytes(payload, filename=image.filename)

        if result.get("status") == "failed":
            raise HTTPException(status_code=422, detail=result)

        top3 = result.get("top3")
        if top3:
            # result["palette"] = generate_palette( result["top3"],result["undertone"])
            result["palette"] = generate_palette(result["top3"], result["undertone"], result["mst"])
            
        return result
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
