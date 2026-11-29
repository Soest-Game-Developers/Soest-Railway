// The bus driver's record, kept on the device between sessions.
//
// The train driver keeps his own record of every service; the bus is worked by
// its own hand, so it keeps its own: how many runs have been taken, how many
// stops were made on time and the best score, with the delays carried at the
// stops and the passengers carried under them.
//
// There is no server, so the figures live in the browser's own storage, and a
// window that refuses storage still plays: the record simply is not kept.

const KEY = 'soest-railway-bus-record';

const EMPTY = { runs: 0, onTime: 0, best: 0, delay: 0, carried: 0 };

/// The record as it stands on this device.
export function readBusRecord() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      runs: Number(stored.runs) || 0,
      onTime: Number(stored.onTime) || 0,
      best: Number(stored.best) || 0,
      delay: Number(stored.delay) || 0,
      carried: Number(stored.carried) || 0
    };
  } catch {
    return { ...EMPTY };
  }
}

/// Adds one finished bus service to the record and returns the whole of it:
/// the stops made on time, the score of the run, the minutes of delay the
/// driver carried at the stops, and the passengers carried.
export function addBusRun({ onTime = 0, score = 0, delay = 0, carried = 0 } = {}) {
  const record = readBusRecord();
  const next = {
    runs: record.runs + 1,
    onTime: record.onTime + Math.max(0, Math.round(onTime)),
    best: Math.max(record.best, Math.round(score)),
    delay: record.delay + Math.max(0, Math.round(delay)),
    carried: record.carried + Math.max(0, Math.round(carried))
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // A device that refuses storage still plays the game.
  }
  return next;
}
