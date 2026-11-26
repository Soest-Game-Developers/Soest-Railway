// The driver's record, kept on the device: how many runs have been taken,
// how many stops have been made on time and the best score so far.

const KEY = 'soest-railway-record';

const EMPTY = { runs: 0, onTime: 0, best: 0 };

export function readRecord() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      runs: Number(stored.runs) || 0,
      onTime: Number(stored.onTime) || 0,
      best: Number(stored.best) || 0
    };
  } catch {
    return { ...EMPTY };
  }
}

/// Adds one finished run to the record and returns the whole record.
export function addRun({ onTime, score }) {
  const record = readRecord();
  const next = {
    runs: record.runs + 1,
    onTime: record.onTime + Math.max(0, Math.round(onTime || 0)),
    best: Math.max(record.best, Math.round(score || 0))
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // A device that refuses storage still plays the game.
  }
  return next;
}
