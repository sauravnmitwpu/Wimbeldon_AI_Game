"""Optional standalone Python FastAPI tactical AI microservice.

Run via Docker Compose (`docker compose up`) or directly with:
    uvicorn tactical_server:app --host 0.0.0.0 --port 8000
"""

from fastapi import FastAPI
from pydantic import BaseModel
import math

app = FastAPI(title="Wimbledon Tactical AI Service")


class PointContext(BaseModel):
    server_points: int
    receiver_points: int
    agent_pos_x: float
    opponent_pos_x: float
    opponent_dist_from_net: float
    surface: str = "grass"


@app.get("/health")
def health():
    return {"ok": True, "service": "wimbledon-python-ai"}


@app.post("/predict-shot")
def predict_shot(ctx: PointContext):
    """Lightweight grass-court tactical shot selector & rally win probability estimate."""
    pressure = 1.0 if ctx.receiver_points >= 3 else 0.0
    net_rusher = ctx.opponent_dist_from_net < 5.2
    deep_defender = ctx.opponent_dist_from_net > 10.6

    if net_rusher:
        shot = "lob"
        reason = "Opponent approaching net — arcing defensive lob recommended."
    elif deep_defender and abs(ctx.opponent_pos_x) > 1.8:
        shot = "drop"
        reason = "Opponent stretched deep behind baseline — ryegrass drop shot maximizes kill chance."
    elif pressure > 0:
        shot = "slice"
        reason = "High-pressure point — low grass slice reduces unforced error risk."
    else:
        shot = "topspin" if abs(ctx.opponent_pos_x) < 1.2 else "flat"
        reason = "Exploit open court angle with Magnus topspin or flat drive."

    open_space = abs(ctx.opponent_pos_x) / 4.115
    logit = 0.25 + open_space * 0.9 - pressure * 0.3
    win_prob = round(1.0 / (1.0 + math.exp(-logit)), 3)

    return {
        "recommendedShot": shot,
        "estimatedPointWinProb": win_prob,
        "tacticNote": reason,
    }
