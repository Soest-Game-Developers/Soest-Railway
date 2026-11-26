// The log of the runs taken, kept on the device: the last ten, newest last,
// so the results card can show them with what each one cost.

const KEY = 'soest-railway-log';
const LIMIT = 10;

function read() {
  try {
    const runs = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(runs) ? runs : [];
  } catch {
    return [];
  }
}

/// Adds the run just finished to the log, keeping the last ten, and returns
/// the whole log with the new run's place in it.
export function recordLog(entry) {
  const runs = read();
  runs.push(entry);
  const kept = runs.slice(-LIMIT);
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // A device that refuses storage still plays the game.
  }
  return { runs: kept, index: kept.length - 1 };
}

/// The runs taken so far, oldest first.
export function readLog() {
  return read();
}
