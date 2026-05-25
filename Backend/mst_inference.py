import os
import tempfile
import time
import logging
from functools import wraps
from pathlib import Path
from typing import Any, Optional

import math
import cv2
import mediapipe as mp
import numpy as np
import onnxruntime as ort
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
from PIL import Image
from skimage import color as skcolor
from skimage import measure

NUM_CLASSES = 10
TARGET_SIZE = 224
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
N_TTA = 5

SKIN_L_MIN, SKIN_L_MAX = 20, 90
SKIN_A_MIN, SKIN_A_MAX = 3, 25
SKIN_B_MIN, SKIN_B_MAX = 3, 40
MIN_SKIN_PX = 500

MST_NAMES = {
    1: {"name": "Monk 1", "description": "Very Light", "hex": "#f6ede4"},
    2: {"name": "Monk 2", "description": "Light", "hex": "#f3e7db"},
    3: {"name": "Monk 3", "description": "Light Medium", "hex": "#f7ead0"},
    4: {"name": "Monk 4", "description": "Medium Light", "hex": "#eadaba"},
    5: {"name": "Monk 5", "description": "Medium", "hex": "#d7bd96"},
    6: {"name": "Monk 6", "description": "Medium Dark", "hex": "#a07850"},
    7: {"name": "Monk 7", "description": "Dark Medium", "hex": "#825c43"},
    8: {"name": "Monk 8", "description": "Dark", "hex": "#604134"},
    9: {"name": "Monk 9", "description": "Very Dark", "hex": "#3a312a"},
    10: {"name": "Monk 10", "description": "Deepest", "hex": "#292420"},
}

LEFT_CHEEK_IDX = [116, 123, 147, 213, 192, 214, 210, 211, 32, 208, 206, 203]
RIGHT_CHEEK_IDX = [345, 352, 376, 433, 416, 434, 430, 431, 262, 428, 426, 423]
FOREHEAD_IDX = [
    10,
    338,
    297,
    332,
    284,
    251,
    389,
    356,
    454,
    323,
    361,
    288,
    67,
    109,
    10,
    151,
    9,
    8,
    107,
    66,
    105,
    63,
    70,
]
NOSE_TIP = 1
LEFT_EAR = 234
RIGHT_EAR = 454


LOG_LEVEL = os.getenv("MST_LOG_LEVEL", "DEBUG").upper()
logging.basicConfig(level=getattr(logging, LOG_LEVEL, logging.DEBUG))
logger = logging.getLogger("mst_inference")
logging.getLogger("python_multipart").setLevel(logging.INFO)
logging.getLogger("python_multipart.multipart").setLevel(logging.INFO)

# ========================
# UNDERTONE ANALYSIS
# ========================


def _compute_lab_stats(patch: Image.Image):
    img = np.array(patch, dtype=np.float32) / 255.0
    lab = skcolor.rgb2lab(img)

    l = lab[:, :, 0]
    a = lab[:, :, 1]
    b = lab[:, :, 2]

    return {
        "l_mean": float(np.mean(l)),
        "a_mean": float(np.mean(a)),
        "b_mean": float(np.mean(b)),
    }


# def _detect_undertone(lab_stats):
    # a = lab_stats["a_mean"]
    # b = lab_stats["b_mean"]

    # # threshold bisa lu tuning
    # if b > 8:
    #     return "warm"
    # elif b < -8:
    #     return "cool"
    # else:
    #     return "neutral"

def _detect_undertone(lab_stats):
    L = lab_stats["l_mean"]
    b = lab_stats["b_mean"]

    if b == 0:
        return "neutral"

    ita = math.degrees(math.atan((L - 50) / b))

    if ita > 28:
        return "warm"
    elif ita < 10:
        return "cool"
    else:
        return "neutral"

def _summarize(value: Any) -> str:
    if isinstance(value, np.ndarray):
        return f"ndarray(shape={value.shape}, dtype={value.dtype})"
    if isinstance(value, Image.Image):
        return f"PIL.Image(mode={value.mode}, size={value.size})"
    if isinstance(value, Path):
        return f"Path({value})"
    if isinstance(value, dict):
        keys = list(value.keys())[:8]
        return f"dict(keys={keys}, len={len(value)})"
    if isinstance(value, (list, tuple, set)):
        return f"{type(value).__name__}(len={len(value)})"
    text = repr(value)
    return text if len(text) <= 180 else f"{text[:177]}..."


def _trace(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        fn_name = func.__qualname__
        arg_preview = []
        for arg in args[1:]:
            arg_preview.append(_summarize(arg))
        for key, val in kwargs.items():
            arg_preview.append(f"{key}={_summarize(val)}")

        start = time.perf_counter()
        logger.debug("ENTER %s(%s)", fn_name, ", ".join(arg_preview))
        try:
            result = func(*args, **kwargs)
            elapsed = (time.perf_counter() - start) * 1000
            logger.debug("EXIT %s -> %s [%.2f ms]", fn_name, _summarize(result), elapsed)
            return result
        except Exception:
            logger.exception("ERROR in %s", fn_name)
            raise

    return wrapper


class MSTInferenceService:
    @_trace
    def __init__(self) -> None:
        backend_dir = Path(__file__).resolve().parent

        onnx_candidates = [
            backend_dir / "best_v7_web.onnx",
        ]
        mediapipe_candidates = [
            backend_dir / "face_landmarker.task",
        ]

        self.onnx_model = next((path for path in onnx_candidates if path.exists()), onnx_candidates[0])
        self.mediapipe_model = next((path for path in mediapipe_candidates if path.exists()), mediapipe_candidates[0])

        logger.debug("Model path: %s", self.onnx_model)
        logger.debug("MediaPipe path: %s", self.mediapipe_model)

        if not self.onnx_model.exists():
            raise FileNotFoundError(f"ONNX model not found: {self.onnx_model}")
        if not self.mediapipe_model.exists():
            raise FileNotFoundError(f"MediaPipe model not found: {self.mediapipe_model}")

        self.landmarker = self._build_landmarker()
        self.session = self._build_session()
        self.input_name = self.session.get_inputs()[0].name
        self.output_name = self.session.get_outputs()[0].name
        self.device = self._resolve_device_name()

    @_trace
    def _build_landmarker(self):
        mp_base = python.BaseOptions(model_asset_path=str(self.mediapipe_model))
        mp_options = vision.FaceLandmarkerOptions(base_options=mp_base, num_faces=1)
        return vision.FaceLandmarker.create_from_options(mp_options)

    @_trace
    def _build_session(self) -> ort.InferenceSession:
        providers = ort.get_available_providers()
        preferred = []
        if "CUDAExecutionProvider" in providers:
            preferred.append("CUDAExecutionProvider")
        preferred.append("CPUExecutionProvider")
        return ort.InferenceSession(str(self.onnx_model), providers=preferred)

    @_trace
    def _resolve_device_name(self) -> str:
        providers = self.session.get_providers()
        if "CUDAExecutionProvider" in providers:
            return "cuda"
        return "cpu"

    @_trace
    def _get_landmarks(self, path: str):
        try:
            result = self.landmarker.detect(mp.Image.create_from_file(path))
            if result.face_landmarks:
                return result.face_landmarks[0]
        except Exception:
            return None
        return None

    @staticmethod
    @_trace
    def _face_orientation(lm) -> str:
        n = lm[NOSE_TIP]
        l = lm[LEFT_EAR]
        r = lm[RIGHT_EAR]
        dl = abs(n.x - l.x)
        dr = abs(n.x - r.x)
        total = dl + dr
        if total < 1e-6:
            return "frontal"
        if abs(dr - dl) / total < 0.15:
            return "frontal"
        return "right" if dl < dr else "left"

    @staticmethod
    @_trace
    def _landmark_points(lm, idx, h: int, w: int):
        return np.array([[int(lm[i].x * w), int(lm[i].y * h)] for i in idx if i < len(lm)], dtype=np.int32)

    @staticmethod
    @_trace
    def _make_mask(pts, h: int, w: int):
        if len(pts) < 3:
            return None
        hull = cv2.convexHull(pts)
        mask = np.zeros((h, w), dtype=np.uint8)
        cv2.fillConvexPoly(mask, hull, 255)
        return mask

    @staticmethod
    @_trace
    def _skin_filter(img_np, region_mask):
        lab = skcolor.rgb2lab(img_np)
        l_chan, a_chan, b_chan = lab[:, :, 0], lab[:, :, 1], lab[:, :, 2]
        skin = (
            (l_chan >= SKIN_L_MIN)
            & (l_chan <= SKIN_L_MAX)
            & (a_chan >= SKIN_A_MIN)
            & (a_chan <= SKIN_A_MAX)
            & (b_chan >= SKIN_B_MIN)
            & (b_chan <= SKIN_B_MAX)
        )
        combined = (region_mask > 0) & skin
        out = img_np.copy()
        out[~combined] = 0.0
        return out, combined

    @staticmethod
    @_trace
    def _to_patch(masked, valid) -> Optional[Image.Image]:
        if int(valid.sum()) < MIN_SKIN_PX:
            return None

        rows = np.any(valid, axis=1)
        cols = np.any(valid, axis=0)
        row_idx = np.where(rows)[0]
        col_idx = np.where(cols)[0]
        if row_idx.size == 0 or col_idx.size == 0:
            return None

        r0, r1 = row_idx[[0, -1]]
        c0, c1 = col_idx[[0, -1]]
        crop = masked[r0 : r1 + 1, c0 : c1 + 1]
        ch, cw = crop.shape[:2]
        pil = Image.fromarray((crop * 255).astype(np.uint8))

        if ch >= TARGET_SIZE and cw >= TARGET_SIZE:
            return pil.resize((TARGET_SIZE, TARGET_SIZE), Image.BILINEAR)

        canvas = Image.new("RGB", (TARGET_SIZE, TARGET_SIZE), (0, 0, 0))
        canvas.paste(
            pil,
            (
                (TARGET_SIZE - min(cw, TARGET_SIZE)) // 2,
                (TARGET_SIZE - min(ch, TARGET_SIZE)) // 2,
            ),
        )
        return canvas

    @_trace
    def _extract_patch(self, image_path: Path):
        try:
            image = Image.open(str(image_path)).convert("RGB").resize((512, 512), Image.BILINEAR)
            img_np = np.array(image, dtype=np.float32) / 255.0
        except Exception as exc:
            return None, f"load_error: {exc}"

        h, w = img_np.shape[:2]
        lm = self._get_landmarks(str(image_path))

        if lm is not None:
            orientation = self._face_orientation(lm)

            if orientation == "frontal":
                left_mask = self._make_mask(self._landmark_points(lm, LEFT_CHEEK_IDX, h, w), h, w)
                right_mask = self._make_mask(self._landmark_points(lm, RIGHT_CHEEK_IDX, h, w), h, w)
                if left_mask is not None and right_mask is not None:
                    masked, valid = self._skin_filter(img_np, np.maximum(left_mask, right_mask))
                    patch = self._to_patch(masked, valid)
                    if patch:
                        return patch, "both_cheeks"

            cheek_order = [RIGHT_CHEEK_IDX, LEFT_CHEEK_IDX] if orientation == "left" else [LEFT_CHEEK_IDX, RIGHT_CHEEK_IDX]
            for cheek_idx in cheek_order:
                cheek_mask = self._make_mask(self._landmark_points(lm, cheek_idx, h, w), h, w)
                if cheek_mask is not None:
                    masked, valid = self._skin_filter(img_np, cheek_mask)
                    patch = self._to_patch(masked, valid)
                    if patch:
                        return patch, "single_cheek"

            forehead_mask = self._make_mask(self._landmark_points(lm, FOREHEAD_IDX, h, w), h, w)
            if forehead_mask is not None:
                masked, valid = self._skin_filter(img_np, forehead_mask)
                patch = self._to_patch(masked, valid)
                if patch:
                    return patch, "forehead"

        lab = skcolor.rgb2lab(img_np)
        l_chan, a_chan, b_chan = lab[:, :, 0], lab[:, :, 1], lab[:, :, 2]
        skin = (
            (l_chan >= SKIN_L_MIN)
            & (l_chan <= SKIN_L_MAX)
            & (a_chan >= SKIN_A_MIN)
            & (a_chan <= SKIN_A_MAX)
            & (b_chan >= SKIN_B_MIN)
            & (b_chan <= SKIN_B_MAX)
        )

        if int(skin.sum()) < MIN_SKIN_PX:
            return None, "no_skin_found"

        labeled = measure.label(skin)
        regions = measure.regionprops(labeled)
        if not regions:
            return None, "no_region"

        largest = max(regions, key=lambda region: region.area)
        blob_mask = labeled == largest.label
        masked = img_np.copy()
        masked[~blob_mask] = 0.0
        patch = self._to_patch(masked, blob_mask)
        return (patch, "blob_fallback") if patch else (None, "blob_too_small")

    @staticmethod
    @_trace
    def _normalize_patch(patch: Image.Image) -> np.ndarray:
        arr = np.array(patch.resize((TARGET_SIZE, TARGET_SIZE), Image.BILINEAR), dtype=np.float32) / 255.0
        arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
        arr = np.transpose(arr, (2, 0, 1))
        return arr[np.newaxis, ...].astype(np.float32)

    @staticmethod
    @_trace
    def _tta_patch(patch: Image.Image, idx: int) -> Image.Image:
        arr = np.array(patch.resize((TARGET_SIZE, TARGET_SIZE), Image.BILINEAR), dtype=np.uint8)
        if idx % 2 == 1:
            arr = cv2.flip(arr, 1)

        if idx > 0:
            alpha = 1.0 + (0.03 * ((idx % 3) - 1))
            beta = 4.0 * ((idx % 3) - 1)
            arr = cv2.convertScaleAbs(arr, alpha=alpha, beta=beta)

        return Image.fromarray(arr)

    @staticmethod
    @_trace
    def _softmax(logits: np.ndarray) -> np.ndarray:
        shifted = logits - np.max(logits)
        exps = np.exp(shifted)
        return exps / np.sum(exps)

    @_trace
    def _predict_from_patch(self, patch: Image.Image):
        logits_sum = None
        for i in range(N_TTA):
            aug_patch = patch if i == 0 else self._tta_patch(patch, i)
            input_tensor = self._normalize_patch(aug_patch)
            output = self.session.run([self.output_name], {self.input_name: input_tensor})[0]
            logits = np.asarray(output, dtype=np.float32).reshape(-1)
            logits_sum = logits if logits_sum is None else (logits_sum + logits)

        probs = self._softmax(logits_sum)
        pred_idx = int(np.argmax(probs))
        mst = pred_idx + 1
        confidence = float(probs[pred_idx])

        top3_idx = np.argsort(probs)[::-1][:3]
        top3 = [
            {
                "mst": int(i) + 1,
                "name": MST_NAMES[int(i) + 1]["name"],
                "probability": round(float(probs[i]), 4),
            }
            for i in top3_idx
        ]

        return mst, confidence, top3, probs.tolist()

    @_trace
    def predict_from_path(self, image_path: Path, filename: Optional[str] = None):
        image_path = Path(image_path)
        result = {
            "file": filename or image_path.name,
            "status": "failed",
            "error": None,
        }

        patch, method = self._extract_patch(image_path)
        if patch is None:
            result["error"] = method
            return result
        lab_stats = _compute_lab_stats(patch)
        undertone = _detect_undertone(lab_stats)

        mst, confidence, top3, all_probs = self._predict_from_patch(patch)
        mst_info = MST_NAMES[mst]

        result.update(
            {
                "status": "success",
                "mst": mst,
                "name": mst_info["name"],
                "description": mst_info["description"],
                "hex": mst_info["hex"],
                "confidence": round(confidence, 4),
                "top3": top3,
                "extraction": method,
                "all_probs": [round(float(p), 4) for p in all_probs],
                "undertone": undertone,
                "lab_stats": lab_stats,
            }
        )
        return result

    @_trace
    def predict_from_bytes(self, image_bytes: bytes, filename: str = "image"):
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
            tmp.write(image_bytes)
            tmp_path = Path(tmp.name)

        try:
            return self.predict_from_path(tmp_path, filename=filename)
        finally:
            if tmp_path.exists():
                os.unlink(tmp_path)


_service: Optional[MSTInferenceService] = None


@_trace
def get_service() -> MSTInferenceService:
    global _service
    if _service is None:
        _service = MSTInferenceService()
    return _service

