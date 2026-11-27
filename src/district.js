// The new district at the edge of town: what has been built of it so far.
//
// The works are not finished in one visit. Every service taken on is a visit to
// the site, and each visit moves the works on a stage: the earthworks are cut,
// the frames go up, the roofs go on, and then the houses are finished — after
// which the site moves on to the next plot and starts again from the ground.
// What has been built stays built, so the town grows between visits rather
// than standing still.

const KEY = 'soest-railway-district';

/// How many stages one plot takes: the earthworks, the frames, the roofs and
/// then the houses finished with their fronts in.
export const STAGES = 4;

/// How many plots the district is raised on, one after the other.
export const PLOTS = 3;

function read() {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (!saved) return { stage: 0, plot: 0, visits: 0 };
    const parsed = JSON.parse(saved);
    return {
      stage: Math.max(0, Math.min(STAGES - 1, Number(parsed.stage) || 0)),
      plot: Math.max(0, Math.min(PLOTS - 1, Number(parsed.plot) || 0)),
      visits: Math.max(0, Number(parsed.visits) || 0)
    };
  } catch {
    return { stage: 0, plot: 0, visits: 0 };
  }
}

/// The stage the works have reached, and which plot they are on.
export function districtState() {
  return read();
}

/// Another visit to the site: the works move on a stage, and once the plot is
/// finished the site moves on to the next one. The last plot of all simply
/// stands finished, so the district is never pulled down again.
export function recordVisit() {
  const state = read();
  let stage = state.stage + 1;
  let plot = state.plot;

  if (stage >= STAGES) {
    stage = 0;
    if (plot + 1 < PLOTS) plot += 1;
    else stage = STAGES - 1;
  }

  const next = { stage, plot, visits: state.visits + 1 };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // The device has no room for it; the district simply starts again.
  }
  return next;
}
