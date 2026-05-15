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
