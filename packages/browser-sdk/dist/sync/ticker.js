/**
 * Steady timer that keeps running while the tab is in the background.
 * Browsers slow page timers down to about one per minute for hidden tabs; timers in a
 * dedicated worker are not slowed that way. A frozen mobile tab still stops completely.
 * Falls back to a page timer when a worker cannot be created.
 */
export function startTicker(ms, tick) {
    let worker = null, url = '', last = 0;
    // Worker and page timers run side by side; whichever comes first counts.
    const fire = () => { const now = performance.now(); if (now - last < ms * 0.6)
        return; last = now; tick(); };
    const timer = setInterval(fire, ms);
    try {
        url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${Math.max(100, Math.floor(ms))})`], { type: 'text/javascript' }));
        worker = new Worker(url);
        worker.onmessage = fire;
        worker.onerror = () => { worker?.terminate(); worker = null; };
    }
    catch {
        worker = null;
    }
    return () => { clearInterval(timer); worker?.terminate(); if (url)
        URL.revokeObjectURL(url); };
}
