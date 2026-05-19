importScripts('/stockfish.js');

let engine = typeof STOCKFISH === "function" ? STOCKFISH() : new Worker('/stockfish.js');
let pendingMoves = {};

engine.onmessage = function(event) {
    const line = typeof event === 'object' ? event.data : event;

    const multipvMatch = line.match(/\bmultipv\s+(\d+)\b/);
    const scoreMatch   = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)\b/);
    const pvMatch      = line.match(/\bpv\s+(.+)/);
    const depthMatch   = line.match(/\bdepth\s+(\d+)\b/);

    if (multipvMatch && scoreMatch && pvMatch) {
        const rank  = parseInt(multipvMatch[1]);
        const type  = scoreMatch[1];
        const value = parseInt(scoreMatch[2]);
        const pv    = pvMatch[1].trim().split(/\s+/);
        const move  = pv[0];

        const isMate = type === 'mate';
        // rawCp: from side-to-move perspective (Stockfish default)
        const rawCp = isMate ? (value > 0 ? 10000 : -10000) : value;

        let displayScore;
        if (isMate) {
            displayScore = (value > 0 ? '+' : '') + 'M' + Math.abs(value);
        } else {
            displayScore = (value / 100).toFixed(2);
            if (value > 0) displayScore = '+' + displayScore;
        }

        if (rank === 1) {
            self.postMessage({
                type: 'eval',
                data: { display: displayScore, rawCp, isMate }
            });
            if (depthMatch) {
                self.postMessage({ type: 'progress', data: { currentDepth: parseInt(depthMatch[1]) } });
            }
        }

        // rawCp stored so main thread can compute brilliant/quality gaps
        pendingMoves[rank] = { move, score: displayScore, pv, rank, rawCp };
    }

    const bestMoveMatch = line.match(/\bbestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)\b/);
    if (bestMoveMatch) {
        const moves = Object.values(pendingMoves)
            .sort((a, b) => a.rank - b.rank)
            .slice(0, 5);

        // topmoves BEFORE bestmove so refs are updated when bestmove handler fires
        if (moves.length > 0) {
            self.postMessage({ type: 'topmoves', data: moves });
        }
        self.postMessage({ type: 'bestmove', data: { move: bestMoveMatch[1] } });
        pendingMoves = {};
    }
};

self.onmessage = function(e) {
    const { action, fen, depth } = e.data;
    if (action === 'analyze') {
        engine.postMessage('stop');
        engine.postMessage('setoption name MultiPV value 5');
        engine.postMessage(`position fen ${fen}`);
        engine.postMessage(`go depth ${depth}`);
        pendingMoves = {};
    }
};
