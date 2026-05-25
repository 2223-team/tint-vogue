from pydantic import BaseModel
from typing import List, Dict, Any


class PaletteResponse(BaseModel):
    mst: int
    name: str
    description: str
    hex: str
    confidence: float
    top3: List[Dict[str, Any]]
    palette: Dict[str, List[str], Any]
    