import asyncio
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

router = APIRouter()

class ChatRequest(BaseModel):
    user_query: str
    fen: str
    stockfish_eval: float

async def simulated_stream(query, fen, eval_score):
    response = f"FEN: {fen} | Eval: {eval_score}. \nAnswering: '{query}'..."
    for chunk in response.split(" "):
        yield chunk + " "
        await asyncio.sleep(0.05)

@router.post("/stream")
async def chat_stream(request: ChatRequest):
    return StreamingResponse(
        simulated_stream(request.user_query, request.fen, request.stockfish_eval),
        media_type="text/event-stream"
    )
