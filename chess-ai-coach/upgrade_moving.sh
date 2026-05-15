#!/bin/bash

# ==============================================================================
# Phase 4: Confetti, Move Indicators (Dots), and Red King Check Indicator
# ==============================================================================

echo "🎉 Upgrading frontend with Confetti and Visual Move Indicators..."

cd frontend || {
    echo "❌ Please run this from the root chess-ai-coach directory!"
    exit 1
}

# Install the confetti library (and its TypeScript types)
echo "📦 Installing canvas-confetti..."
npm install canvas-confetti @types/canvas-confetti --legacy-peer-deps

# Overwrite the page.tsx
echo "🔄 Updating page.tsx with new UI features..."

cat <<'EOF' >src/app/page.tsx
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import confetti from 'canvas-confetti';

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export default function Home() {
  const workerRef = useRef<Worker | null>(null);
  
  // Game & Timeline State
  const [game, setGame] = useState(new Chess());
  const [viewIndex, setViewIndex] = useState(0); 
  
  // Engine State
  const [depth, setDepth] = useState(12);
  const [evaluation, setEvaluation] = useState({ display: "0.00", rawCp: 0, isMate: false });
  const [bestMove, setBestMove] = useState("");

  // Interaction Visuals State
  const [moveFrom, setMoveFrom] = useState("");
  const [optionSquares, setOptionSquares] = useState<Record<string, any>>({});

  const verboseHistory = game.history({ verbose: true });
  const displayFen = viewIndex === 0 ? START_FEN : verboseHistory[viewIndex - 1].after;
  const currentTurnRef = useRef('w');

  // Clear interaction states when time-traveling
  useEffect(() => {
    setOptionSquares({});
    setMoveFrom("");
  }, [displayFen]);

  // Check for End Game (Checkmate/Stalemate) on main game timeline
  useEffect(() => {
    if (game.isCheckmate()) {
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#10b981', '#3b82f6', '#ef4444', '#f59e0b'] // Bright colors
      });
    } else if (game.isDraw() || game.isStalemate()) {
      confetti({
        particleCount: 100,
        spread: 100,
        origin: { y: 0.6 },
        colors: ['#94a3b8', '#cbd5e1'] // Grey/Silver for draw
      });
    }
  }, [game.fen()]);

  // Stockfish Web Worker Setup
  useEffect(() => {
    workerRef.current = new Worker('/stockfish.worker.js');

    workerRef.current.onmessage = (event) => {
      const { type, data } = event.data;
      if (type === 'eval') {
        const isWhiteToMove = currentTurnRef.current === 'w';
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

    return () => workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    const tempChess = new Chess(displayFen);
    currentTurnRef.current = tempChess.turn();
    workerRef.current?.postMessage({ action: 'analyze', fen: displayFen, depth });
    setBestMove("");
  }, [displayFen, depth]);

  // --- Interaction Logic (Dots & Clicks) ---
  function getMoveOptions(square: string) {
    const tempChess = new Chess();
    for (let i = 0; i < viewIndex; i++) tempChess.move(verboseHistory[i]);

    const moves = tempChess.moves({ square, verbose: true });
    if (moves.length === 0) {
      setOptionSquares({});
      return false;
    }

    const newSquares: Record<string, any> = {};
    moves.forEach((move) => {
      const isCapture = tempChess.get(move.to) && tempChess.get(move.to).color !== tempChess.get(square).color;
      newSquares[move.to] = {
        background: isCapture 
          ? 'radial-gradient(circle, rgba(0,0,0,.2) 85%, transparent 85%)' 
          : 'radial-gradient(circle, rgba(0,0,0,.2) 25%, transparent 25%)',
        borderRadius: '50%'
      };
    });
    // Highlight the selected piece square
    newSquares[square] = { background: 'rgba(255, 255, 0, 0.4)' };
    setOptionSquares(newSquares);
    return true;
  }

  function onSquareClick(square: string) {
    // If we click a target square after selecting a piece, try to move
    if (moveFrom) {
      const success = onDrop(moveFrom, square, 'q');
      if (success) {
        setMoveFrom("");
        setOptionSquares({});
        return;
      }
    }
    // Otherwise, show options for the clicked square
    if (getMoveOptions(square)) {
      setMoveFrom(square);
    } else {
      setMoveFrom("");
    }
  }

  function onPieceDragBegin(piece: string, sourceSquare: string) {
    getMoveOptions(sourceSquare);
  }

  const onDrop = (sourceSquare: string, targetSquare: string, piece: string) => {
    const gameCopy = new Chess();
    for (let i = 0; i < viewIndex; i++) gameCopy.move(verboseHistory[i]);
    
    try {
      const move = gameCopy.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: piece[1]?.toLowerCase() ?? 'q'
      });

      if (move) {
        setGame(gameCopy);
        setViewIndex(viewIndex + 1);
        setOptionSquares({});
        setMoveFrom("");
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  };

  // --- Dynamic Styling (Check Red Glow + Move Dots) ---
  const calculateCustomStyles = () => {
    const tempChess = new Chess(displayFen);
    let styles = { ...optionSquares };

    // Find the King's square if in check
    if (tempChess.inCheck() || tempChess.isCheckmate()) {
      const turn = tempChess.turn();
      const board = tempChess.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (board[r][c]?.type === 'k' && board[r][c]?.color === turn) {
            const file = String.fromCharCode(97 + c);
            const rank = 8 - r;
            styles[`${file}${rank}`] = { 
              background: 'radial-gradient(ellipse at center, rgba(239, 68, 68, 0.9) 0%, rgba(239, 68, 68, 0) 70%)' 
            };
          }
        }
      }
    }
    return styles;
  };

  // Smoothed Eval Bar
  const calculateEvalFill = () => {
    if (evaluation.isMate) return evaluation.rawCp > 0 ? 100 : 0;
    const cp = evaluation.rawCp;
    const fill = 50 + (50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1));
    return Math.max(2, Math.min(98, fill)); 
  };

  const goBack = () => setViewIndex(Math.max(0, viewIndex - 1));
  const goForward = () => setViewIndex(Math.min(verboseHistory.length, viewIndex + 1));
  const goStart = () => setViewIndex(0);
  const goEnd = () => setViewIndex(verboseHistory.length);

  const movePairs = [];
  for (let i = 0; i < verboseHistory.length; i += 2) {
    movePairs.push({
      w: verboseHistory[i], wIndex: i + 1,
      b: verboseHistory[i + 1], bIndex: i + 2
    });
  }

  return (
    <div className="h-screen w-full bg-slate-900 text-slate-100 flex flex-col md:flex-row overflow-hidden">
      
      {/* LEFT: Chat Column */}
      <div className="w-full md:w-1/4 h-1/3 md:h-full border-b md:border-r border-slate-700 flex flex-col bg-slate-800">
        <div className="p-4 border-b border-slate-700 font-bold text-emerald-400">AI Coach Chat</div>
        <div className="flex-1 p-4 overflow-y-auto"><p className="text-sm text-slate-400 italic">Chat interaction coming soon...</p></div>
        <div className="p-4 border-t border-slate-700 flex">
          <input type="text" placeholder="Ask about this position..." className="flex-1 bg-slate-700 rounded-l-md px-3 py-2 outline-none" />
          <button className="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-r-md">Ask</button>
        </div>
      </div>

      {/* CENTER: Board & Eval Column */}
      <div className="w-full md:w-2/4 h-1/3 md:h-full flex flex-col items-center justify-center p-8 bg-slate-900">
        <div className="flex flex-row items-stretch w-full max-w-[550px] gap-4">
          
          <div className="w-8 bg-slate-800 rounded-md overflow-hidden border border-slate-600 flex flex-col justify-end relative shadow-inner">
            <div className="bg-slate-200 w-full transition-all duration-500 ease-out absolute bottom-0" style={{ height: `${calculateEvalFill()}%` }} />
            <div className={`absolute w-full text-center font-bold text-xs py-1 z-10 ${calculateEvalFill() > 50 ? 'top-0 text-slate-800' : 'bottom-0 text-slate-200'}`}>
              {evaluation.display}
            </div>
          </div>

          <div className="flex-1 drop-shadow-2xl">
            <Chessboard 
              position={displayFen} 
              onPieceDrop={onDrop}
              onSquareClick={onSquareClick}
              onPieceDragBegin={onPieceDragBegin}
              customSquareStyles={calculateCustomStyles()}
              customDarkSquareStyle={{ backgroundColor: '#475569' }}
              customLightSquareStyle={{ backgroundColor: '#cbd5e1' }}
              animationDuration={200}
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-4 items-center bg-slate-800 px-6 py-3 rounded-md w-full max-w-[550px] shadow-inner">
          <div className="flex items-center space-x-2">
            <label className="text-emerald-400 font-bold text-sm">Depth:</label>
            <input type="range" min="5" max="20" value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="accent-emerald-500" />
            <span className="w-6 text-sm">{depth}</span>
          </div>
          <div className="border-l border-slate-600 pl-4 text-sm flex-1">
            <span className="text-emerald-400 font-bold">Best Move: </span> 
            <span className="text-white">{bestMove || "Thinking..."}</span>
          </div>
        </div>
      </div>

      {/* RIGHT: Move History Column */}
      <div className="w-full md:w-1/4 h-1/3 md:h-full border-t md:border-l border-slate-700 flex flex-col bg-slate-800">
        <div className="p-4 border-b border-slate-700 font-bold text-blue-400 flex justify-between items-center">
          <span>Move History</span>
          <span className="text-xs text-slate-400 font-normal">Click a move to view</span>
        </div>
        
        <div className="flex items-center justify-center space-x-2 p-3 border-b border-slate-700 bg-slate-850">
          <button onClick={goStart} disabled={viewIndex === 0} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'<<'}</button>
          <button onClick={goBack} disabled={viewIndex === 0} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'<'}</button>
          <button onClick={goForward} disabled={viewIndex === verboseHistory.length} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'>'}</button>
          <button onClick={goEnd} disabled={viewIndex === verboseHistory.length} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'>>'}</button>
        </div>

        <div className="flex-1 p-4 overflow-y-auto font-mono text-sm text-slate-300 no-scrollbar">
          {movePairs.length === 0 ? (
            <p className="text-slate-500 italic">No moves played yet.</p>
          ) : (
            <div className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 items-center">
              {movePairs.map((pair, i) => (
                <React.Fragment key={i}>
                  <div className="text-slate-500 text-right pr-2 select-none">{i + 1}.</div>
                  <div onClick={() => setViewIndex(pair.wIndex)} className={`cursor-pointer px-2 py-1 rounded transition-colors text-center ${viewIndex === pair.wIndex ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-700'}`}>{pair.w.san}</div>
                  {pair.b ? <div onClick={() => setViewIndex(pair.bIndex)} className={`cursor-pointer px-2 py-1 rounded transition-colors text-center ${viewIndex === pair.bIndex ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-700'}`}>{pair.b.san}</div> : <div />}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
EOF

echo "✅ Boom! The visual upgrades are live."
