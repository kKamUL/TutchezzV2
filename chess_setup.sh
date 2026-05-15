#!/bin/bash

# ==============================================================================
# Complete Chess AI Coach Monorepo Setup (Next.js + FastAPI)
# ==============================================================================

PROJECT_NAME="chess-ai-coach"
echo "🚀 Creating full setup in directory: $PROJECT_NAME..."

mkdir -p $PROJECT_NAME
cd $PROJECT_NAME

# ------------------------------------------------------------------------------
# 1. BACKEND SETUP (FastAPI)
# ------------------------------------------------------------------------------
echo "🐍 Setting up Backend (FastAPI)..."
mkdir -p backend/app/api/v1

cat <<'EOF' >backend/requirements.txt
fastapi>=0.100.0
uvicorn>=0.23.0
pydantic>=2.0.0
requests>=2.31.0
httpx>=0.24.1
python-dotenv>=1.0.0
EOF

cat <<'EOF' >backend/app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1 import chat

app = FastAPI(title="Chess AI Coach API")

# Configure CORS for Next.js (port 3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api/v1/chat")

@app.get("/")
async def root():
    return {"message": "Backend running."}
EOF

cat <<'EOF' >backend/app/api/v1/chat.py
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
EOF

# ------------------------------------------------------------------------------
# 2. FRONTEND SETUP (Next.js)
# ------------------------------------------------------------------------------
echo "⚛️ Setting up Frontend (Next.js)..."
mkdir -p frontend/src/app
mkdir -p frontend/public

# Download Stockfish JS directly into public (bypasses bundler issues)
curl -sL https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.0/stockfish.js -o frontend/public/stockfish.js

cat <<'EOF' >frontend/package.json
{
  "name": "chess-coach-next",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint"
  },
  "dependencies": {
    "chess.js": "^1.0.0-beta.8",
    "next": "14.2.3",
    "react": "^18.3.1",
    "react-chessboard": "^4.7.2",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@types/node": "^20",
    "@types/react": "^18",
    "@types/react-dom": "^18",
    "autoprefixer": "^10.4.19",
    "eslint": "^8",
    "eslint-config-next": "14.2.3",
    "postcss": "^8.4.38",
    "tailwindcss": "^3.4.3",
    "typescript": "^5"
  }
}
EOF

cat <<'EOF' >frontend/next.config.mjs
/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://127.0.0.1:8000/api/:path*',
      },
    ]
  },
};
export default nextConfig;
EOF

cat <<'EOF' >frontend/tailwind.config.ts
import type { Config } from "tailwindcss";
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: { extend: {} },
  plugins: [],
};
export default config;
EOF

cat <<'EOF' >frontend/postcss.config.js
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
EOF

cat <<'EOF' >frontend/tsconfig.json
{
  "compilerOptions": {
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{"name": "next"}],
    "paths": {"@/*": ["./src/*"]}
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
EOF

# Global CSS with scrollbar hiding
cat <<'EOF' >frontend/src/app/globals.css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer utilities {
  .no-scrollbar::-webkit-scrollbar { display: none; }
  .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
}
EOF

# Next.js Root Layout
cat <<'EOF' >frontend/src/app/layout.tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chess AI Coach",
  description: "Next.js + FastAPI Chess App",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-900 text-slate-100">{children}</body>
    </html>
  );
}
EOF

# Web Worker explicitly in the public folder so Next.js serves it directly
cat <<'EOF' >frontend/public/stockfish.worker.js
importScripts('/stockfish.js');

let engine = typeof STOCKFISH === "function" ? STOCKFISH() : new Worker('/stockfish.js');

engine.onmessage = function(event) {
    const line = typeof event === 'object' ? event.data : event;
    const scoreMatch = line.match(/score (cp|mate) (-?\d+)/);
    
    if (scoreMatch) {
        const type = scoreMatch[1];
        const value = parseInt(scoreMatch[2], 10);
        
        let displayScore = "";
        let isMate = type === 'mate';
        
        if (isMate) {
            displayScore = `M${Math.abs(value)}`;
        } else {
            displayScore = (value / 100).toFixed(2);
            if (value > 0) displayScore = "+" + displayScore;
        }

        self.postMessage({ 
            type: 'eval', 
            data: { display: displayScore, rawCp: type === 'cp' ? value : (value > 0 ? 10000 : -10000), isMate } 
        });
    }
    
    const bestMoveMatch = line.match(/bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/);
    if (bestMoveMatch) {
        self.postMessage({ type: 'bestmove', data: bestMoveMatch[1] });
    }
};

self.onmessage = function(e) {
    const { action, fen, depth } = e.data;
    if (action === 'analyze') {
        engine.postMessage('stop');
        engine.postMessage(`position fen ${fen}`);
        engine.postMessage(`go depth ${depth}`);
    }
};
EOF

# The Main React Component
cat <<'EOF' >frontend/src/app/page.tsx
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';

export default function Home() {
  const workerRef = useRef<Worker | null>(null);
  
  const [game, setGame] = useState(new Chess());
  const [fen, setFen] = useState(game.fen());
  const [history, setHistory] = useState<string[]>([]);
  
  const [depth, setDepth] = useState(12);
  const [evaluation, setEvaluation] = useState({ display: "0.00", rawCp: 0, isMate: false });
  const [bestMove, setBestMove] = useState("");

  useEffect(() => {
    // Load worker from the public directory
    workerRef.current = new Worker('/stockfish.worker.js');

    workerRef.current.onmessage = (event) => {
      const { type, data } = event.data;
      if (type === 'eval') {
        const isWhiteToMove = game.turn() === 'w';
        const absoluteCp = isWhiteToMove ? data.rawCp : -data.rawCp;
        
        let displayAdjusted = data.display;
        if (!data.isMate && !isWhiteToMove && data.display !== "0.00") {
             displayAdjusted = (absoluteCp / 100).toFixed(2);
             if (absoluteCp > 0) displayAdjusted = "+" + displayAdjusted;
        }
        setEvaluation({ ...data, display: displayAdjusted, rawCp: absoluteCp });
      } else if (type === 'bestmove') {
        setBestMove(data);
      }
    };

    analyzePosition(game.fen(), depth);
    return () => workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    analyzePosition(fen, depth);
  }, [depth, fen]);

  const analyzePosition = (currentFen: string, currentDepth: number) => {
    workerRef.current?.postMessage({ action: 'analyze', fen: currentFen, depth: currentDepth });
  };

  const onDrop = (sourceSquare: string, targetSquare: string, piece: string) => {
    const gameCopy = new Chess(game.fen());
    try {
      const move = gameCopy.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: piece[1]?.toLowerCase() ?? 'q'
      });

      if (move) {
        setGame(gameCopy);
        setFen(gameCopy.fen());
        setHistory(gameCopy.history());
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  };

  const calculateEvalFill = () => {
    if (evaluation.isMate) return evaluation.rawCp > 0 ? 100 : 0;
    const clampedCp = Math.max(-1000, Math.min(1000, evaluation.rawCp));
    return 50 + (clampedCp / 20);
  };

  return (
    <div className="h-screen w-full bg-slate-900 text-slate-100 flex flex-col md:flex-row overflow-hidden">
      
      {/* Chat Column */}
      <div className="w-full md:w-1/4 h-1/3 md:h-full border-b md:border-r border-slate-700 flex flex-col bg-slate-800">
        <div className="p-4 border-b border-slate-700 font-bold text-emerald-400">AI Coach Chat</div>
        <div className="flex-1 p-4 overflow-y-auto"><p className="text-sm text-slate-400 italic">Chat here...</p></div>
        <div className="p-4 border-t border-slate-700 flex">
          <input type="text" placeholder="Ask..." className="flex-1 bg-slate-700 rounded-l-md px-3 py-2 outline-none" />
          <button className="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-r-md">Ask</button>
        </div>
      </div>

      {/* Board & Eval Column */}
      <div className="w-full md:w-2/4 h-1/3 md:h-full flex flex-col items-center justify-center p-8 bg-slate-900">
        <div className="flex flex-row items-stretch w-full max-w-[500px] gap-4">
          <div className="w-8 bg-slate-800 rounded-md overflow-hidden border border-slate-600 flex flex-col justify-end relative">
            <div className="bg-slate-200 w-full transition-all duration-300 absolute bottom-0" style={{ height: `${calculateEvalFill()}%` }} />
            <div className={`absolute w-full text-center font-bold text-xs py-1 z-10 ${calculateEvalFill() > 50 ? 'top-0 text-slate-800' : 'bottom-0 text-slate-200'}`}>
              {evaluation.display}
            </div>
          </div>
          <div className="flex-1 drop-shadow-2xl">
            <Chessboard position={fen} onPieceDrop={onDrop} />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-4 items-center bg-slate-800 px-6 py-3 rounded-md w-full max-w-[500px]">
          <div className="flex items-center space-x-2">
            <label className="text-emerald-400 font-bold text-sm">Depth:</label>
            <input type="range" min="5" max="20" value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="accent-emerald-500" />
            <span className="w-6 text-sm">{depth}</span>
          </div>
          <div className="border-l border-slate-600 pl-4 text-sm">
            <span className="text-emerald-400 font-bold">Best Move: </span> 
            <span>{bestMove || "Thinking..."}</span>
          </div>
        </div>
      </div>

      {/* History Column */}
      <div className="w-full md:w-1/4 h-1/3 md:h-full border-t md:border-l border-slate-700 flex flex-col bg-slate-800">
        <div className="p-4 border-b border-slate-700 font-bold text-blue-400">Move History</div>
        <div className="flex-1 p-4 overflow-y-auto font-mono text-sm text-slate-300">
          {history.length === 0 ? <p className="text-slate-500 italic">No moves.</p> : history.join(', ')}
        </div>
      </div>

    </div>
  );
}
EOF

# ------------------------------------------------------------------------------
# 3. INSTALLATION
# ------------------------------------------------------------------------------
echo "📦 Installing Frontend Dependencies (Ignoring peer conflicts)..."
cd frontend
# using --legacy-peer-deps explicitly forces npm to ignore the React 18/19 conflict you saw
npm install --legacy-peer-deps

echo ""
echo "✅ Setup Complete! Everything is wired up."
echo ""
echo "To run your Next.js app:"
echo "  cd $PROJECT_NAME/frontend"
echo "  npm run dev"
echo "  Then open http://localhost:3000 in your browser."
