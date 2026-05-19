"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import confetti from 'canvas-confetti';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ReferenceLine,
} from 'recharts';

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const BACKEND   = "http://localhost:8000";

// ── Types ────────────────────────────────────────────────────────────────────
interface TopMove { move: string; score: string; pv: string[]; rank: number; rawCp: number; }
interface ChatMsg  { role: 'user' | 'assistant'; content: string; }
interface PosEval  { whiteCp: number; topMoveUci: string; topMoves: TopMove[]; isWhiteTurn: boolean; }
type MoveQuality  = 'brilliant' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
type LeftTab      = 'chat' | 'appearance';
type PieceSetId   = typeof PIECE_SETS[number]['id'];

// ── Themes ───────────────────────────────────────────────────────────────────
const BOARD_THEMES = [
  { name: 'Klasyczna',    dark: '#475569', light: '#cbd5e1' },
  { name: 'Zielona',      dark: '#769656', light: '#eeeed2' },
  { name: 'Brązowa',      dark: '#b58863', light: '#f0d9b5' },
  { name: 'Niebieska',    dark: '#4a90d9', light: '#dae6f0' },
  { name: 'Fioletowa',    dark: '#7c5cbf', light: '#e8d5f5' },
  { name: 'Różowa',       dark: '#c2637a', light: '#f5d5dc' },
  { name: 'Turkusowa',    dark: '#3a8f8f', light: '#c5e8e8' },
  { name: 'Czarno-biała', dark: '#555555', light: '#eeeeee' },
] as const;

const PIECE_SETS = [
  { id: 'default',     name: 'Domyślne'     },
  { id: 'cburnett',    name: 'CBurnett'     },
  { id: 'merida',      name: 'Merida'       },
  { id: 'alpha',       name: 'Alpha'        },
  { id: 'pirouetti',   name: 'Pirouetti'    },
  { id: 'chessnut',    name: 'Chessnut'     },
  { id: 'chess7',      name: 'Chess7'       },
  { id: 'horsey',      name: 'Horsey'       },
  { id: 'fantasy',     name: 'Fantasy'      },
  { id: 'reillycraig', name: 'Reilly Craig' },
] as const;

const LICHESS = (set: string, p: string) => `https://lichess1.org/assets/piece/${set}/${p}.svg`;

// ── i18n ─────────────────────────────────────────────────────────────────────
type Lang = 'en' | 'ar' | 'zh' | 'pl';

const LANGS: Record<Lang, { name: string; flag: string; dir: 'ltr' | 'rtl' }> = {
  en: { name: 'English', flag: '🇬🇧', dir: 'ltr' },
  ar: { name: 'العربية', flag: '🇸🇦', dir: 'rtl' },
  zh: { name: '中文',    flag: '🇨🇳', dir: 'ltr' },
  pl: { name: 'Polski',  flag: '🇵🇱', dir: 'ltr' },
};

const I18N: Record<Lang, {
  chatTab: string; appearTab: string; online: string; connecting: string; offline: string;
  placeholder: string; send: string; sending: string; welcome: string; you: string; aiCoach: string;
  boardSec: string; piecesSec: string; depth: string; best: string; analyzing: string;
  flip: string; sfTitle: string; analysisBtn: string;
  histHeader: string; histHint: string; noMoves: string;
  accTitle: string; accWhite: string; accBlack: string;
  analyzingPos: string; analyzeBtn: string; depthNote: string; allDone: string;
  noChart: string; threshNote: string; distribution: string;
}> = {
  en: {
    chatTab:'💬 AI Coach', appearTab:'🎨 Appearance',
    online:'Llama 3 online', connecting:'connecting…', offline:'Offline',
    placeholder:'Ask about this position…', send:'Send', sending:'…',
    welcome:'Ask why a move was best, request strategic advice or position analysis…',
    you:'You', aiCoach:'AI Coach',
    boardSec:'Board', piecesSec:'Pieces',
    depth:'Depth:', best:'Best:', analyzing:'analyzing…', flip:'Flip',
    sfTitle:'Stockfish Analysis', analysisBtn:'Analysis',
    histHeader:'Move History', histHint:'click to review', noMoves:'No moves yet.',
    accTitle:'📊 Game Accuracy Analysis', accWhite:'♙ White', accBlack:'♟ Black',
    analyzingPos:'Analyzing positions…', analyzeBtn:'Analyze missing positions',
    depthNote:'Depth 14 — consistent analysis (like chess.com)',
    allDone:'✓ All positions analyzed at depth 14',
    noChart:'Play a game to see the chart.',
    threshNote:'Dashed line = 85% (good game threshold)',
    distribution:'Move distribution',
  },
  pl: {
    chatTab:'💬 Trener AI', appearTab:'🎨 Wygląd',
    online:'Llama 3 online', connecting:'łączenie…', offline:'Offline',
    placeholder:'Zapytaj o tę pozycję…', send:'Wyślij', sending:'…',
    welcome:'Zapytaj dlaczego dany ruch był najlepszy, poproś o poradę lub analizę pozycji…',
    you:'Ty', aiCoach:'AI Coach',
    boardSec:'Szachownica', piecesSec:'Figury',
    depth:'Głębokość:', best:'Najlepszy:', analyzing:'analizuję…', flip:'Odwróć',
    sfTitle:'Analiza Stockfish', analysisBtn:'Analiza',
    histHeader:'Historia ruchów', histHint:'kliknij aby cofnąć', noMoves:'Brak ruchów.',
    accTitle:'📊 Analiza dokładności partii', accWhite:'♙ Białe', accBlack:'♟ Czarne',
    analyzingPos:'Analizuję pozycje…', analyzeBtn:'Analizuj brakujące pozycje',
    depthNote:'Głębokość 14 — spójna analiza (jak chess.com)',
    allDone:'✓ Wszystkie pozycje zanalizowane na głębokości 14',
    noChart:'Zagraj partię aby zobaczyć wykres.',
    threshNote:'Przerywana linia = 85% (próg dobrej gry)',
    distribution:'Rozkład ruchów',
  },
  ar: {
    chatTab:'💬 مدرب الذكاء', appearTab:'🎨 المظهر',
    online:'Llama 3 متصل', connecting:'جارٍ الاتصال…', offline:'غير متصل',
    placeholder:'اسأل عن هذه الوضعية…', send:'إرسال', sending:'…',
    welcome:'اسأل عن أفضل حركة، اطلب نصيحة استراتيجية أو تحليل الوضعية…',
    you:'أنت', aiCoach:'مدرب الذكاء',
    boardSec:'رقعة الشطرنج', piecesSec:'القطع',
    depth:'العمق:', best:'الأفضل:', analyzing:'جارٍ التحليل…', flip:'قلب',
    sfTitle:'تحليل Stockfish', analysisBtn:'تحليل',
    histHeader:'سجل الحركات', histHint:'انقر للمراجعة', noMoves:'لا توجد حركات.',
    accTitle:'📊 تحليل دقة المباراة', accWhite:'♙ أبيض', accBlack:'♟ أسود',
    analyzingPos:'جارٍ تحليل المواضع…', analyzeBtn:'تحليل المواضع المتبقية',
    depthNote:'العمق 14 — تحليل متسق (مثل chess.com)',
    allDone:'✓ تم تحليل جميع المواضع على العمق 14',
    noChart:'العب مباراة لرؤية الرسم البياني.',
    threshNote:'الخط المتقطع = 85% (حد اللعب الجيد)',
    distribution:'توزيع الحركات',
  },
  zh: {
    chatTab:'💬 AI教练', appearTab:'🎨 外观',
    online:'Llama 3 已连接', connecting:'连接中…', offline:'离线',
    placeholder:'询问当前局面…', send:'发送', sending:'…',
    welcome:'询问为何某步棋最佳，请求战略建议或局面分析…',
    you:'你', aiCoach:'AI教练',
    boardSec:'棋盘', piecesSec:'棋子',
    depth:'深度:', best:'最佳:', analyzing:'分析中…', flip:'翻转',
    sfTitle:'Stockfish分析', analysisBtn:'分析',
    histHeader:'走棋记录', histHint:'点击回放', noMoves:'暂无走法。',
    accTitle:'📊 对局准确率分析', accWhite:'♙ 白棋', accBlack:'♟ 黑棋',
    analyzingPos:'正在分析局面…', analyzeBtn:'分析缺失局面',
    depthNote:'深度14 — 统一分析（如chess.com）',
    allDone:'✓ 所有局面已在深度14完成分析',
    noChart:'请先下一盘棋来查看图表。',
    threshNote:'虚线 = 85%（良好对局基准）',
    distribution:'走法分布',
  },
};

// ── Move quality ─────────────────────────────────────────────────────────────
const QUALITY_CFG: Record<MoveQuality, { icon: string; label: string }> = {
  brilliant:  { icon: '💎', label: 'Brilliant'      },
  best:       { icon: '⭐', label: 'Najlepszy'       },
  excellent:  { icon: '✨', label: 'Doskonały'       },
  good:       { icon: '👍', label: 'Dobry'           },
  inaccuracy: { icon: '🔶', label: 'Niedokładność'   },
  mistake:    { icon: '❗', label: 'Błąd'            },
  blunder:    { icon: '💀', label: 'Grubas'          },
};

function classifyMove(
  isWhite: boolean, beforeCp: number, afterCp: number,
  playedUci: string, topMoveUci: string, topMoves: TopMove[],
): MoveQuality {
  const isTop = playedUci === topMoveUci;
  const cpLoss = isWhite ? (beforeCp - afterCp) : (afterCp - beforeCp);
  if (isTop) {
    const gap = topMoves.length > 1 ? Math.abs(topMoves[0].rawCp - topMoves[1].rawCp) : 0;
    return gap > 100 ? 'brilliant' : 'best';
  }
  if (cpLoss <= 10)  return 'excellent';
  if (cpLoss <= 30)  return 'good';
  if (cpLoss <= 90)  return 'inaccuracy';
  if (cpLoss <= 250) return 'mistake';
  return 'blunder';
}

// ── Accuracy helpers — chess.com win-probability formula ─────────────────────
// winPct: 0–100 scale, from White's perspective
function winPct(cp: number): number {
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}

// IMPORTANT: beforeCp and afterCp MUST come from the SAME analysis depth.
// Using mixed depths causes artificial delta≤0 → inflated 100% accuracy.
function calcMoveAccuracy(isWhite: boolean, beforeCp: number, afterCp: number): number {
  // win% from moving side's perspective, 0–100 scale
  const prev = isWhite ? winPct(beforeCp) : 100 - winPct(beforeCp);
  const next = isWhite ? winPct(afterCp)  : 100 - winPct(afterCp);
  // delta already in percentage-point units (0–100) → no ×100 needed
  const delta = Math.max(0, prev - next);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * delta) - 3.1668));
}

function accuracyGrade(v: number | null): string {
  if (v === null) return 'text-slate-500';
  if (v >= 95) return 'text-cyan-400';
  if (v >= 85) return 'text-emerald-400';
  if (v >= 75) return 'text-lime-400';
  if (v >= 60) return 'text-yellow-400';
  if (v >= 45) return 'text-orange-400';
  return 'text-red-400';
}

function accuracyLabel(v: number | null): string {
  if (v === null) return '—';
  if (v >= 95) return 'Mistrzowska';
  if (v >= 85) return 'Doskonała';
  if (v >= 75) return 'Dobra';
  if (v >= 60) return 'Poprawna';
  if (v >= 45) return 'Niedokładna';
  return 'Błędna';
}

// ─────────────────────────────────────────────────────────────────────────────
export default function Home() {
  // refs
  const workerRef      = useRef<Worker | null>(null);
  const boardAreaRef   = useRef<HTMLDivElement>(null);
  const chatEndRef     = useRef<HTMLDivElement>(null);
  const topMovesRef    = useRef<TopMove[]>([]);
  const currentTurnRef = useRef('w');
  const currentFenRef  = useRef(START_FEN);
  const isWhiteTurnRef = useRef(true);
  const evalRef        = useRef(0);
  const depthTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gameOverFired  = useRef(false);

  // game
  const [game,        setGame]        = useState(new Chess());
  const [viewIndex,   setViewIndex]   = useState(0);

  // engine
  const [depth,       setDepth]       = useState(12);
  const [sliderDepth, setSliderDepth] = useState(12);
  const [analyzingAt, setAnalyzingAt] = useState(0);
  const [evaluation,  setEvaluation]  = useState({ display: "0.00", rawCp: 0, isMate: false });
  const [bestMove,    setBestMove]    = useState("");
  const [topMoves,    setTopMoves]    = useState<TopMove[]>([]);
  const [positionEvals, setPosEvals]  = useState<Record<string, PosEval>>({});

  // board
  const [boardWidth,  setBoardWidth]  = useState(360);
  const [boardFlipped, setFlipped]    = useState(false);
  const [moveFrom,    setMoveFrom]    = useState("");
  const [optionSq,    setOptionSq]    = useState<Record<string, object>>({});

  // appearance
  const [leftTab,     setLeftTab]     = useState<LeftTab>('chat');
  const [themeIdx,    setThemeIdx]    = useState(0);
  const [pieceSet,    setPieceSet]    = useState<PieceSetId>('default');

  // chat
  const [chatMsgs,    setChatMsgs]    = useState<ChatMsg[]>([]);
  const [chatInput,   setChatInput]   = useState("");
  const [streaming,   setStreaming]   = useState(false);
  const [llamaOk,     setLlamaOk]     = useState<boolean | null>(null);

  // theme & language
  const [dark, setDark]           = useState(true);
  const [lang, setLang]           = useState<Lang>('pl');
  const [langOpen, setLangOpen]   = useState(false);
  const i = I18N[lang];

  // accuracy — separate from positionEvals to guarantee uniform depth
  const [showAccModal, setShowAccModal]   = useState(false);
  const [batchProg,    setBatchProg]      = useState<{ cur: number; tot: number } | null>(null);
  // accEvals: Record<fen, whiteCp> populated ONLY by batch analysis at depth 14
  // Never mixed with live-analysis evals — that would corrupt accuracy calculation
  const [accEvals,     setAccEvals]       = useState<Record<string, number>>({});
  const [batchNeeded,  setBatchNeeded]    = useState(false);

  const verboseHistory = game.history({ verbose: true });
  const displayFen     = viewIndex === 0 ? START_FEN : verboseHistory[viewIndex - 1].after;
  const theme          = BOARD_THEMES[themeIdx];
  const gameIsOver     = game.isGameOver();

  // ── Derived data ────────────────────────────────────────────────────────────
  const movePairs = useMemo(() => {
    const pairs: { w: (typeof verboseHistory)[0]; wIdx: number; b?: (typeof verboseHistory)[0]; bIdx: number }[] = [];
    for (let i = 0; i < verboseHistory.length; i += 2)
      pairs.push({ w: verboseHistory[i], wIdx: i + 1, b: verboseHistory[i + 1], bIdx: i + 2 });
    return pairs;
  }, [verboseHistory]);

  // Per-move accuracy — uses accEvals ONLY (uniform depth 14)
  const { whiteAcc, blackAcc } = useMemo(() => {
    const wA: (number | null)[] = [];
    const bA: (number | null)[] = [];
    for (let pair = 0; pair < movePairs.length; pair++) {
      const wm = verboseHistory[pair * 2];
      const bm = verboseHistory[pair * 2 + 1];
      // accEvals[fen] is a plain number (whiteCp), undefined if not yet analyzed
      const wBef = wm !== undefined ? accEvals[wm.before] : undefined;
      const wAft = wm !== undefined ? accEvals[wm.after]  : undefined;
      const bBef = bm !== undefined ? accEvals[bm.before] : undefined;
      const bAft = bm !== undefined ? accEvals[bm.after]  : undefined;
      wA.push(wBef !== undefined && wAft !== undefined ? calcMoveAccuracy(true,  wBef, wAft) : null);
      bA.push(bBef !== undefined && bAft !== undefined ? calcMoveAccuracy(false, bBef, bAft) : null);
    }
    return { whiteAcc: wA, blackAcc: bA };
  }, [movePairs, verboseHistory, accEvals]);

  const chartData = useMemo(() =>
    movePairs.map((_, i) => ({
      move: i + 1,
      'Białe': whiteAcc[i] !== null ? +whiteAcc[i]!.toFixed(1) : undefined,
      'Czarne': blackAcc[i] !== null ? +blackAcc[i]!.toFixed(1) : undefined,
    })),
  [movePairs, whiteAcc, blackAcc]);

  const avg = (arr: (number | null)[]) => {
    const v = arr.filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const finalAcc = useMemo(() => ({
    white:  avg(whiteAcc),
    black:  avg(blackAcc),
    wCount: whiteAcc.filter(v => v !== null).length,
    bCount: blackAcc.filter(v => v !== null).length,
    wTotal: movePairs.length,
    bTotal: verboseHistory.filter(m => m.color === 'b').length,
  }), [whiteAcc, blackAcc, movePairs, verboseHistory]);

  // Move quality badges
  const moveQualities = useMemo((): (MoveQuality | null)[] =>
    verboseHistory.map(m => {
      const bef = positionEvals[m.before]; const aft = positionEvals[m.after];
      if (!bef || !aft) return null;
      return classifyMove(m.color === 'w', bef.whiteCp, aft.whiteCp,
        m.from + m.to + (m.promotion ?? ''), bef.topMoveUci, bef.topMoves);
    }),
  [verboseHistory, positionEvals]);

  // Stockfish arrows
  const arrows = useMemo((): [Square, Square, string][] =>
    topMoves.slice(0, 5).map((m, i) => {
      const alpha = (0.88 - i * 0.16).toFixed(2);
      return [
        m.move.slice(0, 2) as Square, m.move.slice(2, 4) as Square,
        i === 0 ? `rgba(50,220,100,${alpha})` : `rgba(30,130,240,${alpha})`,
      ];
    }),
  [topMoves]);

  // Custom pieces
  const customPieces = useMemo(() => {
    if (pieceSet === 'default') return undefined;
    const map: Record<string, (p: { squareWidth: number; isDragging: boolean }) => JSX.Element> = {};
    (['wP','wN','wB','wR','wQ','wK','bP','bN','bB','bR','bQ','bK'] as const).forEach(p => {
      const src = LICHESS(pieceSet, p);
      map[p] = ({ squareWidth }) => (
        <img src={src} alt={p} draggable={false}
             style={{ width: squareWidth, height: squareWidth,
                      pointerEvents: 'none', userSelect: 'none', display: 'block' }} />
      );
    });
    return map;
  }, [pieceSet]);

  // ── Board sizing ────────────────────────────────────────────────────────────
  useEffect(() => {
    const obs = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setBoardWidth(Math.max(160, Math.floor(Math.min(width - 36, height - 120, 620))));
    });
    if (boardAreaRef.current) obs.observe(boardAreaRef.current);
    return () => obs.disconnect();
  }, []);

  // ── Dark / light mode ──────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  // ── Llama status ────────────────────────────────────────────────────────────
  useEffect(() => {
    const check = async () => {
      try { setLlamaOk((await fetch(`${BACKEND}/api/v1/chat/status`)).ok); } catch { setLlamaOk(false); }
    };
    check(); const id = setInterval(check, 15000); return () => clearInterval(id);
  }, []);

  // ── Confetti + auto-open accuracy modal on game over ─────────────────────
  useEffect(() => {
    if (game.isCheckmate())
      confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    else if (game.isDraw() || game.isStalemate())
      confetti({ particleCount: 100, spread: 100, origin: { y: 0.6 }, colors: ['#94a3b8','#cbd5e1'] });

    if (game.isGameOver() && !gameOverFired.current) {
      gameOverFired.current = true;
      setBatchNeeded(true);            // start depth-14 batch in background
      setTimeout(() => setShowAccModal(true), 2500);
    }
    if (!game.isGameOver()) gameOverFired.current = false;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.fen()]);

  // ── Stockfish worker ────────────────────────────────────────────────────────
  useEffect(() => {
    workerRef.current = new Worker('/stockfish.worker.js');
    workerRef.current.onmessage = (e) => {
      const { type, data } = e.data;
      if (type === 'eval') {
        const white = currentTurnRef.current === 'w';
        const abs   = white ? data.rawCp : -data.rawCp;
        evalRef.current = abs;
        let disp = data.display;
        if (!data.isMate && !white && data.display !== "0.00") {
          disp = (abs / 100).toFixed(2); if (abs > 0) disp = '+' + disp;
        }
        setEvaluation({ ...data, display: disp, rawCp: abs });
      } else if (type === 'progress') {
        setAnalyzingAt(data.currentDepth);
      } else if (type === 'topmoves') {
        topMovesRef.current = data; setTopMoves(data);
      } else if (type === 'bestmove') {
        setBestMove(data.move); setAnalyzingAt(0);
        const fen = currentFenRef.current;
        setPosEvals(prev => ({
          ...prev,
          [fen]: { whiteCp: evalRef.current, topMoveUci: data.move,
                   topMoves: [...topMovesRef.current], isWhiteTurn: isWhiteTurnRef.current },
        }));
      }
    };
    return () => workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    const tmp = new Chess(displayFen);
    currentTurnRef.current  = tmp.turn();
    isWhiteTurnRef.current  = tmp.turn() === 'w';
    currentFenRef.current   = displayFen;
    workerRef.current?.postMessage({ action: 'analyze', fen: displayFen, depth });
    setBestMove(""); setTopMoves([]); setAnalyzingAt(0); topMovesRef.current = [];
  }, [displayFen, depth]);

  const handleDepthSlider = (v: number) => {
    setSliderDepth(v);
    if (depthTimerRef.current) clearTimeout(depthTimerRef.current);
    depthTimerRef.current = setTimeout(() => setDepth(v), 350);
  };

  useEffect(() => { setOptionSq({}); setMoveFrom(""); }, [displayFen]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chatMsgs]);

  // ── Batch accuracy analysis (separate temp worker) ──────────────────────────
  const runBatchAnalysis = useCallback(async () => {
    if (batchProg) return;
    // Collect every FEN in the game that still lacks a depth-14 eval
    const fens = [START_FEN, ...verboseHistory.map(m => m.after)];
    const todo  = fens.filter(f => accEvals[f] === undefined);
    if (!todo.length) return;

    const BATCH_DEPTH = 14;   // consistent depth → accurate accuracy numbers
    setBatchProg({ cur: 0, tot: todo.length });
    const w = new Worker('/stockfish.worker.js');

    for (let i = 0; i < todo.length; i++) {
      const fen = todo[i];
      const tmp = new Chess(fen);
      const isW = tmp.turn() === 'w';
      await new Promise<void>(resolve => {
        let lCp = 0;
        w.onmessage = (e) => {
          const { type, data } = e.data;
          // Keep updating lCp — last value before bestmove = deepest eval
          if (type === 'eval') { lCp = isW ? data.rawCp : -data.rawCp; }
          if (type === 'bestmove') {
            // Store ONLY whiteCp — keeps accEvals lightweight and uniform
            setAccEvals(p => ({ ...p, [fen]: lCp }));
            setBatchProg({ cur: i + 1, tot: todo.length });
            resolve();
          }
        };
        w.postMessage({ action: 'analyze', fen, depth: BATCH_DEPTH });
      });
    }
    w.terminate();
    setBatchProg(null);
  }, [batchProg, verboseHistory, accEvals]);

  // Deferred batch trigger — avoids calling runBatchAnalysis inside game-over effect
  useEffect(() => {
    if (batchNeeded && !batchProg) {
      setBatchNeeded(false);
      runBatchAnalysis();
    }
  }, [batchNeeded, batchProg, runBatchAnalysis]);

  // ── Move helpers ────────────────────────────────────────────────────────────
  const getMoveOptions = useCallback((square: string) => {
    const tmp = new Chess();
    for (let i = 0; i < viewIndex; i++) tmp.move(verboseHistory[i]);
    const moves = tmp.moves({ square: square as Square, verbose: true });
    if (!moves.length) { setOptionSq({}); return false; }
    const sq: Record<string, object> = {};
    moves.forEach(m => {
      const tgt = tmp.get(m.to as Square);
      const cap = !!tgt && tgt.color !== tmp.get(square as Square)?.color;
      sq[m.to] = {
        background: cap
          ? 'radial-gradient(circle, rgba(0,0,0,.22) 85%, transparent 85%)'
          : 'radial-gradient(circle, rgba(0,0,0,.22) 25%, transparent 25%)',
        borderRadius: '50%',
      };
    });
    sq[square] = { background: 'rgba(255,255,0,0.4)' };
    setOptionSq(sq);
    return true;
  }, [viewIndex, verboseHistory]);

  const makeMove = useCallback((from: string, to: string) => {
    const tmp = new Chess();
    for (let i = 0; i < viewIndex; i++) tmp.move(verboseHistory[i]);
    try {
      const m = tmp.move({ from, to, promotion: 'q' });
      if (m) { setGame(tmp); setViewIndex(v => v + 1); setOptionSq({}); setMoveFrom(""); return true; }
    } catch { /**/ }
    return false;
  }, [viewIndex, verboseHistory]);

  const onSquareClick    = useCallback((sq: string) => {
    if (moveFrom) { if (makeMove(moveFrom, sq)) return; }
    if (getMoveOptions(sq)) setMoveFrom(sq);
    else setMoveFrom("");
  }, [moveFrom, makeMove, getMoveOptions]);
  const onPieceDragBegin = useCallback((_: string, f: string) => getMoveOptions(f), [getMoveOptions]);
  const onDrop           = useCallback((f: string, t: string) => makeMove(f, t), [makeMove]);

  // ── Eval bar ────────────────────────────────────────────────────────────────
  const evalFill = () => {
    if (evaluation.isMate) return evaluation.rawCp > 0 ? 98 : 2;
    return Math.max(2, Math.min(98, 50 + 50 * (2 / (1 + Math.exp(-0.004 * evaluation.rawCp)) - 1)));
  };

  const customSquares = () => {
    const tmp = new Chess(displayFen);
    const s: Record<string, object> = { ...optionSq };
    if (tmp.inCheck() || tmp.isCheckmate()) {
      const turn = tmp.turn();
      tmp.board().forEach((row, r) => row.forEach((cell, c) => {
        if (cell?.type === 'k' && cell.color === turn)
          s[String.fromCharCode(97 + c) + (8 - r)] = {
            background: 'radial-gradient(ellipse at center, rgba(239,68,68,.9) 0%, rgba(239,68,68,0) 70%)'
          };
      }));
    }
    return s;
  };

  // ── Chat ─────────────────────────────────────────────────────────────────────
  const sendChat = async () => {
    const q = chatInput.trim();
    if (!q || streaming) return;
    setChatInput("");
    setChatMsgs(m => [...m, { role: 'user', content: q }, { role: 'assistant', content: '' }]);
    setStreaming(true);
    try {
      const res = await fetch(`${BACKEND}/api/v1/chat/stream`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_query: q, fen: displayFen,
          stockfish_eval: evaluation.rawCp / 100, top_moves: topMovesRef.current,
          move_history: game.history().slice(-12).join(' ') }),
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader(); const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        const chunk = dec.decode(value, { stream: true });
        setChatMsgs(msgs => {
          const c = [...msgs]; const l = c[c.length - 1];
          if (l?.role === 'assistant') c[c.length - 1] = { ...l, content: l.content + chunk };
          return c;
        });
      }
    } catch (err) {
      setChatMsgs(msgs => {
        const c = [...msgs]; const l = c[c.length - 1];
        if (l?.role === 'assistant') c[c.length - 1] = { ...l, content: `Błąd: ${err}` };
        return c;
      });
    } finally { setStreaming(false); }
  };

  // ── Navigation ──────────────────────────────────────────────────────────────
  const goBack    = () => setViewIndex(i => Math.max(0, i - 1));
  const goForward = () => setViewIndex(i => Math.min(verboseHistory.length, i + 1));
  const goStart   = () => setViewIndex(0);
  const goEnd     = () => setViewIndex(verboseHistory.length);

  const fill        = evalFill();
  const isAnalyzing = analyzingAt > 0 && !bestMove;

  // ── Accuracy modal open handler ────────────────────────────────────────────
  const openAccModal = () => {
    setShowAccModal(true);
    const fens = [START_FEN, ...verboseHistory.map(m => m.after)];
    if (!batchProg && fens.some(f => accEvals[f] === undefined)) setBatchNeeded(true);
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="h-[100dvh] w-screen bg-slate-900 text-slate-100 flex flex-col md:flex-row overflow-hidden"
         dir={LANGS[lang].dir}>

      {/* ═══ LEFT PANEL ══════════════════════════════════════════════════ */}
      <div className="flex flex-col bg-slate-800 border-b border-slate-700 md:border-b-0 md:border-r
                      h-44 w-full shrink-0 md:h-auto md:w-72">
        {/* Tabs */}
        <div className="shrink-0 flex border-b border-slate-700">
          {(['chat','appearance'] as LeftTab[]).map(tab => (
            <button key={tab} onClick={() => setLeftTab(tab)}
                    className={`flex-1 py-2 text-xs font-bold transition-colors
                      ${leftTab === tab ? 'bg-slate-700 text-emerald-400' : 'text-slate-400 hover:text-slate-200'}`}>
              {tab === 'chat' ? i.chatTab : i.appearTab}
            </button>
          ))}
        </div>

        {leftTab === 'chat' && (<>
          <div className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-700">
            <span className={`w-2 h-2 rounded-full shrink-0 ${llamaOk === null ? 'bg-yellow-400 animate-pulse' : llamaOk ? 'bg-emerald-400' : 'bg-red-400'}`} />
            <span className="text-[10px] text-slate-400">{llamaOk === null ? i.connecting : llamaOk ? i.online : i.offline}</span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2 no-scrollbar">
            {chatMsgs.length === 0 && <p className="text-xs text-slate-500 italic">{i.welcome}</p>}
            {chatMsgs.map((msg, idx) => (
              <div key={idx} className={`text-xs rounded-lg px-2.5 py-2 leading-relaxed whitespace-pre-wrap
                ${msg.role === 'user' ? 'bg-emerald-900/40 text-emerald-100 ml-4' : 'bg-slate-700 text-slate-200 mr-4'}`}>
                <span className={`block text-[10px] font-bold mb-0.5 ${msg.role === 'user' ? 'text-emerald-400' : 'text-blue-400'}`}>
                  {msg.role === 'user' ? i.you : i.aiCoach}
                </span>
                {msg.content || (msg.role === 'assistant' && <span className="animate-pulse text-slate-400">▌</span>)}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <div className="shrink-0 flex gap-1.5 px-3 py-2 border-t border-slate-700">
            <input className="flex-1 min-w-0 bg-slate-700 rounded-l-md px-3 py-1.5 text-xs outline-none placeholder-slate-500"
                   placeholder={i.placeholder} value={chatInput}
                   onChange={e => setChatInput(e.target.value)}
                   onKeyDown={e => e.key === 'Enter' && sendChat()} />
            <button onClick={sendChat} disabled={streaming || !chatInput.trim()}
                    className="shrink-0 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed
                               px-3 py-1.5 rounded-r-md text-xs font-bold transition-colors">
              {streaming ? i.sending : i.send}
            </button>
          </div>
        </>)}

        {leftTab === 'appearance' && (
          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-5 no-scrollbar">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">{i.boardSec}</p>
              <div className="grid grid-cols-4 gap-2">
                {BOARD_THEMES.map((t, idx) => (
                  <button key={t.name} onClick={() => setThemeIdx(idx)} title={t.name}
                          className={`flex flex-col items-center gap-1 rounded p-1 transition-all
                            ${themeIdx === idx ? 'ring-2 ring-emerald-400 bg-slate-700' : 'hover:bg-slate-700'}`}>
                    <div className="grid grid-cols-2 w-8 h-8 rounded overflow-hidden shadow">
                      <div style={{ background: t.light }} /><div style={{ background: t.dark }} />
                      <div style={{ background: t.dark }} /><div style={{ background: t.light }} />
                    </div>
                    <span className="text-[8px] text-slate-400 text-center leading-none">{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">{i.piecesSec}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {PIECE_SETS.map(ps => (
                  <button key={ps.id} onClick={() => setPieceSet(ps.id as PieceSetId)}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors
                            ${pieceSet === ps.id ? 'bg-emerald-600 text-white' : 'bg-slate-700 hover:bg-slate-600 text-slate-300'}`}>
                    {ps.id === 'default'
                      ? <span className="text-base leading-none">♛</span>
                      : <img src={LICHESS(ps.id, 'wQ')} alt="Q" className="w-5 h-5 shrink-0"
                             onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                    <span className="truncate">{ps.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ═══ CENTER – BOARD ══════════════════════════════════════════════ */}
      <div ref={boardAreaRef}
           className="flex-1 min-h-0 min-w-0 flex flex-col items-center justify-center bg-slate-900 overflow-hidden p-2 gap-2">

        <div className="shrink-0 flex flex-row items-stretch gap-3" style={{ width: boardWidth + 32 }}>
          {/* Eval bar */}
          <div className="relative rounded-md overflow-hidden border border-slate-600 shadow-inner bg-slate-700 shrink-0"
               style={{ width: 20, height: boardWidth }}>
            <div className="absolute bottom-0 w-full bg-slate-200 transition-all duration-500 ease-out" style={{ height: `${fill}%` }} />
            <span className={`absolute w-full text-center font-bold z-10 select-none leading-none ${fill > 55 ? 'top-1 text-slate-800' : 'bottom-1 text-slate-200'}`}
                  style={{ fontSize: 7 }}>{evaluation.display}</span>
          </div>

          <div style={{ width: boardWidth, height: boardWidth }}>
            <Chessboard
              boardWidth={boardWidth}
              boardOrientation={boardFlipped ? 'black' : 'white'}
              position={displayFen}
              onPieceDrop={onDrop}
              onSquareClick={onSquareClick}
              onPieceDragBegin={onPieceDragBegin}
              customSquareStyles={customSquares()}
              customDarkSquareStyle={{ backgroundColor: theme.dark }}
              customLightSquareStyle={{ backgroundColor: theme.light }}
              customPieces={customPieces}
              customArrows={arrows}
              animationDuration={180}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="shrink-0 flex flex-wrap items-center gap-3 bg-slate-800 px-4 py-2 rounded-md text-xs shadow-inner"
             style={{ width: boardWidth + 32 }}>
          <button onClick={() => setFlipped(f => !f)}
                  className="flex items-center gap-1 px-2 py-1 bg-slate-700 hover:bg-slate-600 rounded transition-colors text-slate-300">
            <span className="text-sm">⟳</span> {i.flip}
          </button>

          {/* Theme toggle */}
          <button onClick={() => setDark(d => !d)} title={dark ? 'Switch to light' : 'Switch to dark'}
                  className="px-2 py-1 bg-slate-700 hover:bg-slate-600 rounded transition-colors text-slate-300 text-sm">
            {dark ? '☀️' : '🌙'}
          </button>

          {/* Language selector */}
          <div className="relative">
            <button onClick={() => setLangOpen(o => !o)}
                    className="flex items-center gap-1 px-2 py-1 bg-slate-700 hover:bg-slate-600 rounded transition-colors text-slate-300 text-xs">
              🌐 <span>{LANGS[lang].flag}</span>
            </button>
            {langOpen && (
              <div className="absolute bottom-full mb-1 start-0 bg-slate-800 border border-slate-600 rounded-lg shadow-xl z-50 min-w-[130px] overflow-hidden">
                {(Object.keys(LANGS) as Lang[]).map(l => (
                  <button key={l} onClick={() => { setLang(l); setLangOpen(false); }}
                          className={`flex items-center gap-2 px-3 py-2 text-xs w-full text-start transition-colors
                            ${lang === l ? 'bg-emerald-700 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>
                    <span className="text-base">{LANGS[l].flag}</span>
                    <span>{LANGS[l].name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-l border-slate-600 pl-3 flex items-center gap-1.5">
            <label className="text-emerald-400 font-bold whitespace-nowrap">{i.depth}</label>
            <input type="range" min="5" max="20" value={sliderDepth}
                   onChange={e => handleDepthSlider(Number(e.target.value))}
                   className="accent-emerald-500 w-20" />
            <span className="w-9 tabular-nums text-slate-300">
              {isAnalyzing ? <span className="text-yellow-400">{analyzingAt}<span className="text-slate-500">/{depth}</span></span> : sliderDepth}
            </span>
          </div>
          <div className="border-l border-slate-600 pl-3 flex items-center gap-1.5">
            <span className="text-emerald-400 font-bold">{i.best}</span>
            {bestMove
              ? <span className="text-white font-mono">{bestMove}</span>
              : <span className="text-slate-400 italic">{isAnalyzing ? `${i.analyzing} (${analyzingAt}/${depth})` : '…'}</span>}
          </div>
          {/* Analysis button */}
          {verboseHistory.length > 2 && (
            <button onClick={openAccModal}
                    className={`ml-auto flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold transition-all
                      ${gameIsOver ? 'bg-emerald-600 hover:bg-emerald-500 animate-pulse text-white' : 'bg-slate-700 hover:bg-slate-600 text-slate-300'}`}>
              📊 {i.analysisBtn}
            </button>
          )}
        </div>

        {/* Top moves */}
        {topMoves.length > 0 && (
          <div className="shrink-0 bg-slate-800 rounded-md px-4 py-2 text-xs shadow-inner" style={{ width: boardWidth + 32 }}>
            <div className="text-blue-400 font-bold mb-1 text-[10px] uppercase tracking-wide">{i.sfTitle}</div>
            <div className="space-y-0.5">
              {topMoves.map((m, i) => (
                <div key={i} className="flex items-center gap-2 font-mono">
                  <span className="text-slate-500 w-3 text-right shrink-0">{i + 1}.</span>
                  <span className="text-emerald-300 w-9 shrink-0">{m.move}</span>
                  <span className={`w-11 shrink-0 ${m.score.startsWith('+') ? 'text-emerald-400' : m.score.startsWith('-') ? 'text-red-400' : 'text-yellow-400'}`}>{m.score}</span>
                  <span className="text-slate-500 truncate">{m.pv.slice(1, 5).join(' ')}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ═══ RIGHT – HISTORY ════════════════════════════════════════════ */}
      <div className="flex flex-col bg-slate-800 border-t border-slate-700 md:border-t-0 md:border-l
                      h-36 w-full shrink-0 md:h-auto md:w-64">
        <div className="shrink-0 flex items-center justify-between px-3 py-2 border-b border-slate-700">
          <span className="font-bold text-blue-400 text-sm">{i.histHeader}</span>
          <span className="text-[10px] text-slate-500">{i.histHint}</span>
        </div>
        <div className="shrink-0 flex items-center justify-center gap-1.5 px-3 py-2 border-b border-slate-700">
          {([['<<', goStart], ['<', goBack], ['>', goForward], ['>>', goEnd]] as const).map(([lbl, fn]) => {
            const disabled = (lbl === '<<' || lbl === '<') ? viewIndex === 0 : viewIndex === verboseHistory.length;
            return (
              <button key={lbl} onClick={fn} disabled={disabled}
                      className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed rounded text-slate-200 text-xs transition-colors">
                {lbl}
              </button>
            );
          })}
        </div>
        {moveQualities.some(q => q !== null) && (
          <div className="shrink-0 flex flex-wrap gap-x-3 gap-y-0.5 px-3 py-1.5 border-b border-slate-700">
            {(Object.entries(QUALITY_CFG) as [MoveQuality, typeof QUALITY_CFG[MoveQuality]][])
              .filter(([k]) => moveQualities.includes(k))
              .map(([, cfg]) => (
                <span key={cfg.label} className="text-[9px] text-slate-400 flex items-center gap-0.5">
                  {cfg.icon} {cfg.label}
                </span>
              ))}
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 no-scrollbar">
          {movePairs.length === 0
            ? <p className="text-xs text-slate-500 italic">{i.noMoves}</p>
            : (
              <div className="grid grid-cols-[auto_1fr_1fr] gap-x-2 gap-y-0.5 items-center font-mono text-xs text-slate-300">
                {movePairs.map((p, i) => {
                  const wq = moveQualities[p.wIdx - 1];
                  const bq = p.b ? moveQualities[p.bIdx - 1] : null;
                  return (
                    <React.Fragment key={i}>
                      <span className="text-slate-600 text-right pr-1 select-none">{i + 1}.</span>
                      <button onClick={() => setViewIndex(p.wIdx)}
                              className={`flex items-center justify-between gap-0.5 px-1.5 py-0.5 rounded transition-colors
                                ${viewIndex === p.wIdx ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-700'}`}>
                        <span>{p.w.san}</span>
                        {wq && <span style={{ fontSize: 11 }} title={QUALITY_CFG[wq].label}>{QUALITY_CFG[wq].icon}</span>}
                      </button>
                      {p.b
                        ? <button onClick={() => setViewIndex(p.bIdx)}
                                  className={`flex items-center justify-between gap-0.5 px-1.5 py-0.5 rounded transition-colors
                                    ${viewIndex === p.bIdx ? 'bg-emerald-600 text-white font-bold' : 'hover:bg-slate-700'}`}>
                            <span>{p.b.san}</span>
                            {bq && <span style={{ fontSize: 11 }} title={QUALITY_CFG[bq].label}>{QUALITY_CFG[bq].icon}</span>}
                          </button>
                        : <span />}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
        </div>
      </div>

      {/* ═══ ACCURACY MODAL ══════════════════════════════════════════════ */}
      {showAccModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
             onClick={() => setShowAccModal(false)}>
          <div className="bg-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto"
               onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
              <h2 className="font-bold text-lg text-slate-100">{i.accTitle}</h2>
              <button onClick={() => setShowAccModal(false)}
                      className="text-slate-400 hover:text-slate-200 text-xl leading-none px-2">✕</button>
            </div>

            <div className="px-6 py-5 space-y-6">
              {/* Batch progress */}
              {batchProg && (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>{i.analyzingPos} ({batchProg.cur}/{batchProg.tot})</span>
                    <span>{Math.round(batchProg.cur / batchProg.tot * 100)}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                         style={{ width: `${batchProg.cur / batchProg.tot * 100}%` }} />
                  </div>
                </div>
              )}

              {/* Final accuracy stats */}
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: i.accWhite, acc: finalAcc.white, done: finalAcc.wCount, total: finalAcc.wTotal, color: 'text-slate-100' },
                  { label: i.accBlack, acc: finalAcc.black, done: finalAcc.bCount, total: finalAcc.bTotal, color: 'text-slate-400' },
                ].map(({ label, acc, done, total, color }) => (
                  <div key={label} className="bg-slate-900 rounded-xl p-4 text-center">
                    <div className={`text-4xl font-bold tabular-nums mb-1 ${accuracyGrade(acc)}`}>
                      {acc !== null ? acc.toFixed(1) + '%' : '?'}
                    </div>
                    <div className={`text-sm font-semibold ${color}`}>{label}</div>
                    <div className={`text-xs mt-1 font-medium ${accuracyGrade(acc)}`}>{accuracyLabel(acc)}</div>
                    <div className="text-[10px] text-slate-600 mt-1">{done}/{total}</div>
                  </div>
                ))}
              </div>

              {/* Accuracy chart */}
              {chartData.length > 0 ? (
                <div>
                  <div className="flex items-center gap-4 mb-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-300">
                      <span className="w-6 h-0.5 bg-slate-200 inline-block rounded" />Białe
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-300">
                      <span className="w-6 h-0.5 bg-slate-500 inline-block rounded" />Czarne
                    </div>
                    <span className="text-[10px] text-slate-600 ml-auto">Ruch →</span>
                  </div>
                  <div className="bg-slate-900 rounded-xl p-3">
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: -10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="move" tick={{ fill: '#64748b', fontSize: 10 }} />
                        <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }}
                               tickFormatter={v => `${v}%`} />
                        <Tooltip
                          contentStyle={{ background: '#1e293b', border: '1px solid #334155',
                                          borderRadius: 8, fontSize: 12 }}
                          labelStyle={{ color: '#94a3b8' }}
                          formatter={(val) => [typeof val === 'number' ? `${val.toFixed(1)}%` : val]}
                        />
                        <ReferenceLine y={85} stroke="#334155" strokeDasharray="4 4" />
                        <Line type="monotone" dataKey="Białe"
                              stroke="#e2e8f0" strokeWidth={2} dot={{ r: 2.5, fill: '#e2e8f0' }}
                              connectNulls={false} activeDot={{ r: 4 }} />
                        <Line type="monotone" dataKey="Czarne"
                              stroke="#94a3b8" strokeWidth={2} dot={{ r: 2.5, fill: '#94a3b8' }}
                              connectNulls={false} activeDot={{ r: 4 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-[10px] text-slate-600 text-center mt-1">
                    {i.threshNote}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500 text-center py-6">{i.noChart}</p>
              )}

              {/* Analyze missing button */}
              {!batchProg && verboseHistory.length > 0 && (
                (() => {
                  const fens = [START_FEN, ...verboseHistory.map(m => m.after)];
                  const missing = fens.filter(f => accEvals[f] === undefined).length;
                  return missing > 0 ? (
                    <div className="text-center space-y-1.5">
                      <button onClick={() => setBatchNeeded(true)}
                              className="bg-blue-600 hover:bg-blue-500 px-5 py-2 rounded-lg text-sm font-bold transition-colors">
                        🔍 {i.analyzeBtn} ({missing})
                      </button>
                      <p className="text-[10px] text-slate-500">{i.depthNote}</p>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-600 text-center">{i.allDone}</p>
                  );
                })()
              )}

              {/* Quality distribution */}
              {moveQualities.some(q => q !== null) && (
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">{i.distribution}</p>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
                    {(Object.entries(QUALITY_CFG) as [MoveQuality, typeof QUALITY_CFG[MoveQuality]][]).map(([k, cfg]) => {
                      const wCount = moveQualities.filter((q, idx) => q === k && verboseHistory[idx]?.color === 'w').length;
                      const bCount = moveQualities.filter((q, idx) => q === k && verboseHistory[idx]?.color === 'b').length;
                      if (!wCount && !bCount) return null;
                      return (
                        <div key={k} className="flex items-center gap-2 text-xs">
                          <span className="text-base w-5">{cfg.icon}</span>
                          <span className="text-slate-400 flex-1">{cfg.label}</span>
                          <span className="text-slate-300 tabular-nums">{wCount}W</span>
                          <span className="text-slate-500">·</span>
                          <span className="text-slate-500 tabular-nums">{bCount}C</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
