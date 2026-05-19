import json
import httpx
from fastapi import APIRouter
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter()

OLLAMA_BASE = "http://localhost:11434"
MODEL = "llama3"

_POLISH_CHARS  = set('ąćęłńóśźżĄĆĘŁŃÓŚŹŻ')
_POLISH_WORDS  = {
    'dlaczego','jak','jest','się','nie','tego','ten','ta','to','jakie',
    'który','które','gdzie','kiedy','ruch','figura','szachy','czy','co',
    'ale','tutaj','powiedz','wytłumacz','wyjaśnij','pomóż','dobrze',
    'lepiej','najlepszy','najlepsze','pozycja','grać','zagrał','zagram',
    'chcę','chce','proszę','pokaż','daj','może','tego','tę','tą',
}


def _detect_language(text: str) -> str:
    if any(c in _POLISH_CHARS for c in text):
        return "Polish"
    if set(text.lower().split()) & _POLISH_WORDS:
        return "Polish"
    return "English"


class TopMove(BaseModel):
    move: str
    score: str
    pv: List[str]
    rank: int


class ChatRequest(BaseModel):
    user_query: str
    fen: str
    stockfish_eval: float
    top_moves: Optional[List[TopMove]] = []
    move_history: Optional[str] = ""


def _build_system_prompt(
    user_query: str,
    fen: str,
    eval_score: float,
    top_moves: list,
    move_history: str,
) -> str:
    lang = _detect_language(user_query)

    moves_text = ""
    if top_moves:
        moves_text = "\n\nStockfish top moves:\n"
        for m in top_moves:
            pv  = m.pv  if hasattr(m, "pv")  else m.get("pv", [])
            sc  = m.score if hasattr(m, "score") else m.get("score", "")
            mv  = m.move  if hasattr(m, "move")  else m.get("move", "")
            moves_text += f"  {mv} (eval: {sc}) — line: {' '.join(pv[:5])}\n"

    history_text = f"\nRecent moves (SAN): {move_history}" if move_history else ""

    lang_rule = (
        f"CRITICAL LANGUAGE RULE: You MUST write your ENTIRE response in {lang}. "
        f"Every word must be in {lang}. Do NOT use any other language at all. "
        + ("Pisz wyłącznie po polsku. Żadnego angielskiego." if lang == "Polish"
           else "Write only in English.")
    )

    return (
        f"{lang_rule}\n\n"
        "You are an expert chess coach analysing positions with Stockfish. "
        "Be concise, precise, and reference specific squares, pieces, tactics, and strategic concepts.\n\n"
        f"Current position FEN: {fen}\n"
        f"Stockfish evaluation: {eval_score:+.2f} pawns (positive = White advantage)"
        f"{moves_text}{history_text}"
    )


async def _stream_ollama(user_query: str, system: str):
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user",   "content": user_query},
        ],
        "stream": True,
        "options": {"temperature": 0.6, "num_predict": 600},
    }
    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            async with client.stream("POST", f"{OLLAMA_BASE}/api/chat", json=payload) as resp:
                async for raw in resp.aiter_lines():
                    if not raw:
                        continue
                    try:
                        data    = json.loads(raw)
                        content = data.get("message", {}).get("content", "")
                        if content:
                            yield content
                        if data.get("done"):
                            break
                    except json.JSONDecodeError:
                        continue
    except Exception as exc:
        yield f"\n[Błąd AI: {exc}]"


@router.get("/status")
async def status():
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            r = await client.get(f"{OLLAMA_BASE}/api/tags")
            if r.status_code == 200:
                models = [m["name"] for m in r.json().get("models", [])]
                return {"status": "connected", "models": models}
    except Exception:
        pass
    return JSONResponse({"status": "error"}, status_code=503)


@router.post("/stream")
async def chat_stream(request: ChatRequest):
    system = _build_system_prompt(
        request.user_query,
        request.fen,
        request.stockfish_eval,
        request.top_moves or [],
        request.move_history or "",
    )
    return StreamingResponse(
        _stream_ollama(request.user_query, system),
        media_type="text/plain; charset=utf-8",
    )
