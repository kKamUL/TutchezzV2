import asyncio
import subprocess
import httpx
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1 import chat


async def _wait_for_ollama(retries: int = 12, delay: float = 1.5) -> bool:
    for _ in range(retries):
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                r = await client.get("http://localhost:11434/api/tags")
                if r.status_code == 200:
                    return True
        except Exception:
            pass
        await asyncio.sleep(delay)
    return False


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Check if Ollama is already running
    running = await _wait_for_ollama(retries=1, delay=0.5)
    if not running:
        # Try to start Ollama in the background
        subprocess.Popen(
            ["ollama", "serve"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        await _wait_for_ollama(retries=12, delay=1.5)
    yield


app = FastAPI(title="Chess AI Coach API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api/v1/chat")


@app.get("/")
async def root():
    return {"message": "Backend running."}
