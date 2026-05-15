#!/bin/bash

# ==============================================================================
# Phase 3: Clickable Move History, Time Travel, and Smoothed Eval Bar
# ==============================================================================

echo "🔄 Updating page.tsx with Time Travel and improved Evaluation math..."

cd frontend || {
    echo "❌ Please run this from the root chess-ai-coach directory!"
    exit 1
}

cat <<'EOF' >src/app/page.tsx
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export default function Home() {
  const workerRef = useRef<Worker | null>(null);
  
  // Game state: 'game' is the mainline game, 'viewIndex' is where we are looking
  const [game, setGame] = useState(new Chess());
  const [viewIndex, setViewIndex] = useState(0); 
  
  const [depth, setDepth] = useState(12);
  const [evaluation, setEvaluation] = useState({ display: "0.00", rawCp: 0, isMate: false });
  const [bestMove, setBestMove] = useState("");

  // Determine what position the board should currently display
  const verboseHistory = game.history({ verbose: true });
  const displayFen = viewIndex === 0 ? START_FEN : verboseHistory[viewIndex - 1].after;
  
  // Keep track of the turn for the currently viewed FEN to ensure Eval math is correct
  const currentTurnRef = useRef('w');

  useEffect(() => {
    workerRef.current = new Worker('/stockfish.worker.js');

    workerRef.current.onmessage = (event) => {
      const { type, data } = event.data;
      
      if (type === 'eval') {
        // Stockfish evaluation is always relative to the side to move. 
        // We convert it to an absolute value (positive = White winning)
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

  // Trigger analysis whenever the displayed FEN or depth changes
  useEffect(() => {
    const tempChess = new Chess(displayFen);
    currentTurnRef.current = tempChess.turn();
    
    workerRef.current?.postMessage({ action: 'analyze', fen: displayFen, depth });
    
    // Reset eval temporarily while thinking
    setBestMove("");
  }, [displayFen, depth]);

  // Handle piece movement (supports moving from the past to create a new timeline)
  const onDrop = (sourceSquare: string, targetSquare: string, piece: string) => {
    // Reconstruct the game up to the currently viewed point
    const gameCopy = new Chess();
    for (let i = 0; i < viewIndex; i++) {
      gameCopy.move(verboseHistory[i]);
    }
    
    try {
      const move = gameCopy.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: piece[1]?.toLowerCase() ?? 'q'
      });

      if (move) {
        setGame(gameCopy);
        setViewIndex(viewIndex + 1);
        return true;
      }
    } catch (e) {
      return false; // Invalid move
    }
    return false;
  };

  // --- Eval Bar Math (Fixed) ---
  // Uses a sigmoid function to prevent the bar from jumping erratically.
  // 1 pawn advantage (~100cp) = 60%, 5 pawns (~500cp) = 88%
  const calculateEvalFill = () => {
    if (evaluation.isMate) return evaluation.rawCp > 0 ? 100 : 0;
    const cp = evaluation.rawCp;
    const fill = 50 + (50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1));
    return Math.max(2, Math.min(98, fill)); // Clamp between 2% and 98% so it never vanishes
  };

  // --- Move Navigation ---
  const goBack = () => setViewIndex(Math.max(0, viewIndex - 1));
  const goForward = () => setViewIndex(Math.min(verboseHistory.length, viewIndex + 1));
  const goStart = () => setViewIndex(0);
  const goEnd = () => setViewIndex(verboseHistory.length);

  // Group history into White/Black pairs for the UI table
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
          
          {/* Smoothed Evaluation Bar */}
          <div className="w-8 bg-slate-800 rounded-md overflow-hidden border border-slate-600 flex flex-col justify-end relative shadow-inner">
            <div 
              className="bg-slate-200 w-full transition-all duration-500 ease-out absolute bottom-0" 
              style={{ height: `${calculateEvalFill()}%` }} 
            />
            <div className={`absolute w-full text-center font-bold text-xs py-1 z-10 ${calculateEvalFill() > 50 ? 'top-0 text-slate-800' : 'bottom-0 text-slate-200'}`}>
              {evaluation.display}
            </div>
          </div>

          <div className="flex-1 drop-shadow-2xl">
            <Chessboard 
              position={displayFen} 
              onPieceDrop={onDrop} 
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
        
        {/* Navigation Arrows */}
        <div className="flex items-center justify-center space-x-2 p-3 border-b border-slate-700 bg-slate-850">
          <button onClick={goStart} disabled={viewIndex === 0} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'<<'}</button>
          <button onClick={goBack} disabled={viewIndex === 0} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'<'}</button>
          <button onClick={goForward} disabled={viewIndex === verboseHistory.length} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'>'}</button>
          <button onClick={goEnd} disabled={viewIndex === verboseHistory.length} className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-slate-200">{'>>'}</button>
        </div>

        {/* Clickable Move List */}
        <div className="flex-1 p-4 overflow-y-auto font-mono text-sm text-slate-300 no-scrollbar">
          {movePairs.length === 0 ? (
            <p className="text-slate-500 italic">No moves played yet.</p>
          ) : (
            <div className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 items-center">
              {movePairs.map((pair, i) => (
                <React.Fragment key={i}>
                  <div className="text-slate-500 text-right pr-2 select-none">{i + 1}.</div>
                  
                  {/* White Move */}
                  <div 
                    onClick={() => setViewIndex(pair.wIndex)}
                    className={`cursor-pointer px-2 py-1 rounded transition-colors text-center ${viewIndex === pair.wIndex ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-700'}`}
                  >
                    {pair.w.san}
                  </div>
                  
                  {/* Black Move (if exists) */}
                  {pair.b ? (
                    <div 
                      onClick={() => setViewIndex(pair.bIndex)}
                      className={`cursor-pointer px-2 py-1 rounded transition-colors text-center ${viewIndex === pair.bIndex ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-700'}`}
                    >
                      {pair.b.san}
                    </div>
                  ) : <div />}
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

echo "✅ App updated successfully. If your dev server is running, the browser should hot-reload automatically!"
