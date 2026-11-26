// The best runs, kept on this device between sessions.
//
// There is no server, so a finished run goes into the browser's own storage
// and the five best of them come back out. Storage can be refused — private
// windows do — so every read and write is guarded and simply means a run is
// not kept, never that the game breaks.

const KEY = 'soest-railway-runs';
const KEEP = 5;

function read() {
  try {
    const stored = window.localStorage.getItem(KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((run) => run && typeof run.score === 'number');
  } catch {
    return [];
  }
}

function write(runs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(runs));
  } catch {
    // Storage is off: the run simply is not kept.
  }
}

/// Adds a finished run to the best kept on this device, and says which row of
/// the board it landed on — or -1 when it did not make the five.
export function recordRun({ score, onTime, stops }) {
  const runs = read();
  const entry = {
    id: `${Date.now()}${Math.random().toString(16).slice(2, 8)}`,
    score: Math.round(score),
    onTime,
    stops
  };

  runs.push(entry);
  runs.sort((a, b) => b.score - a.score);
  const kept = runs.slice(0, KEEP);
  write(kept);

  return {
    runs: kept,
    index: kept.findIndex((run) => run.id === entry.id)
  };
}
