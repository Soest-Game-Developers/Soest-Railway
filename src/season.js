// The year turn round the line: spring, summer, autumn and winter.
//
// A season is not another kind of weather. It is the year a day's weather is
// drawn from, the light that day is worked in, the colour the country is
// painted and what the year leaves lying along the verges — so the railway,
// its signals and its timetable work exactly as they do on any other day.

/// The four seasons, in the order the year turns them.
///
/// `weathers` is the weather the season brings, by the ids the line already
/// works in, repeated to weight the likelier days. `ambient` and `sun` are
/// the strength of the light as a share of the hour's own, `sunTint` and
/// `skyTint` the colours it is pulled toward, `ground` and `crown` how the
/// country is painted, and `dressing` what is left lying along the line.
export const SEASONS = [
  {
    id: 'spring',
    name: 'Spring',
    weathers: ['clear', 'clear', 'rain', 'fog'],
    ambient: 1.02,
    sun: 0.98,
    sunTint: 0xfff2e0,
    skyTint: 0xe2f2e4,
    ground: 0xf2ffe8,
    crown: { hue: 0.245, spread: 0.05, sat: 0.5, light: 0.36, scale: 0.92 },
    dressing: 'blossom'
  },
  {
    id: 'summer',
    name: 'Summer',
    weathers: ['clear', 'clear', 'clear', 'rain'],
    ambient: 1,
    sun: 1.06,
    sunTint: 0xfff6dc,
    skyTint: 0xffffff,
    ground: 0xffffff,
    crown: { hue: 0.27, spread: 0.05, sat: 0.42, light: 0.26, scale: 1 },
    dressing: 'none'
  },
  {
    id: 'autumn',
    name: 'Autumn',
    weathers: ['leaf', 'leaf', 'rain', 'fog'],
    ambient: 0.96,
    sun: 0.94,
    sunTint: 0xffd9a8,
    skyTint: 0xf3dcb4,
    ground: 0xf8e8cc,
    crown: { hue: 0.085, spread: 0.055, sat: 0.62, light: 0.36, scale: 1 },
    dressing: 'drifts'
  },
  {
    id: 'winter',
    name: 'Winter',
    weathers: ['snow', 'snow', 'fog', 'rain'],
    ambient: 1.04,
    sun: 0.8,
    sunTint: 0xdfe8f4,
    skyTint: 0xd9e4f0,
    ground: 0xe9eff3,
    crown: { hue: 0.09, spread: 0.02, sat: 0.12, light: 0.26, scale: 0.72 },
    dressing: 'snow'
  }
];

/// The season an id names, or nothing.
export function seasonById(id) {
  return SEASONS.find((season) => season.id === id) || null;
}

/// The year a run is taken in, drawn from the four.
export function drawSeason() {
  return SEASONS[Math.floor(Math.random() * SEASONS.length)];
}

/// The weather the season brings, by the id the line already names it by.
export function weatherIdFor(season) {
  const list = season && season.weathers ? season.weathers : ['clear'];
  return list[Math.floor(Math.random() * list.length)];
}
