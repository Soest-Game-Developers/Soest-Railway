// The bus route that works the line: a road through the polder on the station
// side of the railway, with a stop at every station forecourt and one between
// each pair of them where the town will stand.
//
// The road is on the polder's own ground, which is level, so nothing on it
// follows the railway's climb: the bus reads the route for where the road is,
// never for how high the rails are.

import { routePoint } from './route.js';
import { STATIONS } from './world.js';

/// How far off the running line the road is laid, how wide the carriageway is,
/// where each lane runs and where the kerb stands on the stop side. A positive
/// lateral is towards the kerb, so the doors of the bus open onto the stop.
export const ROAD_LATERAL = -14.2;
export const ROAD_HALF = 3.1;
export const LANE = 1.5;
export const KERB = 2.65;

/// The level the road is at: the polder's ground, a little under the ballast.
export const GROUND = 0.05;

/// The working the driver takes on: a town service, its number and where it
/// ends up.
export const ROUTE = {
  number: '5',
  name: 'Stadsdienst',
  destination: 'Baarn',
  limit: 50
};

/// The books the road is worked to: how often a bus leaves each stop, which is
/// what the whole road is timed by.
///
/// The day's book is the hour's own — a service every ten minutes in the rush,
/// fewer in the evening and through the night, and the Sunday and holiday book
/// beside them — and the workings at a stop are read off it.
export const BOOKS = [
  { id: 'rush', name: 'Rush hour', headway: 600, note: 'a bus every ten minutes' },
  { id: 'evening', name: 'Evening', headway: 1200, note: 'a bus every twenty minutes' },
  { id: 'night', name: 'Night', headway: 1800, note: 'a bus every half hour' },
  {
    id: 'holiday',
    name: 'Holiday',
    headway: 1200,
    note: 'the Sunday and holiday book'
  }
];

/// The book a run is worked to: the hour it is taken out in, and whether the
/// day is a Sunday or a holiday.
export function bookFor(timeOfDay = 'morning', holiday = false) {
  if (holiday) return BOOKS[3];
  if (timeOfDay === 'night') return BOOKS[2];
  if (timeOfDay === 'morning') return BOOKS[0];
  return BOOKS[1];
}

/// The hour a working is booked off a stop: the one the road starts with, and
/// the ones after it by the day's own headway.
export function bookedOff(stop, serviceStart, book, number = 0) {
  const headway = book ? book.headway : BOOKS[0].headway;
  return serviceStart + stop.due + number * headway;
}

/// A working's delay, worked out from the clock: how many minutes the service
/// clock has run past the time it was booked off the stop.
export function delayAt(serviceStart, stop, book, clock, number = 0) {
  const booked = bookedOff(stop, serviceStart, book, number);
  return Math.max(0, Math.round((serviceStart + clock - booked) / 60));
}

/// The stops between the stations, where the town will be laid out.
const BETWEEN = ['Polderweg', 'Kerkplein', 'Soestdijk', 'Baarnseweg'];

/// A point on the road: `lateral` metres across the carriageway from its
/// centre, and `up` metres above the ground. The heading is the road's own, so
/// anything put on the road is turned to run along it.
export function busPoint(distance, lateral = 0, up = 0) {
  const point = routePoint(distance, ROAD_LATERAL + lateral, 0);
  return { x: point.x, y: GROUND + up, z: point.z, theta: point.theta };
}

/// The stops of the route as the line stands now: where each one is on the
/// road, its name, the time the bus is booked there in seconds from the start
/// of the run, and how many people are waiting.
///
/// `timeOfDay` is the hour the service is worked at and `crowd` scales the
/// whole road, so a rush hour fills the stops and a night run empties them.
/// The depot the road trails into past the last stop: the wash the bus is
/// drawn through, the fuel point beside it, and the bay it is left standing in
/// at the end of the day, which is where the put-away is worked.
export function depotFor(stops) {
  const last = stops[stops.length - 1];
  const at = Math.round((last ? last.at : 2740) + 46);
  return {
    at,
    from: at - 8,
    to: at + 46,
    mark: at + 34,
    wash: { from: at - 4, to: at + 10 },
    pump: at + 18,
    hut: at + 52
  };
}

export function buildStops(timeOfDay = 'morning', crowd = 1) {
  const busy =
    (timeOfDay === 'morning' ? 1.5 : timeOfDay === 'night' ? 0.35 : 1) * crowd;
  const places = [];

  STATIONS.forEach((station, index) => {
    places.push({
      at: station.at,
      name: station.name,
      station: index,
      shelter: true,
      waiting: Math.max(1, Math.round((3 + index) * busy))
    });

    const next = STATIONS[index + 1];
    if (next) {
      places.push({
        at: Math.round((station.at + next.at) / 2),
        name: BETWEEN[index % BETWEEN.length],
        station: -1,
        shelter: index % 2 === 0,
        waiting: Math.max(1, Math.round(2 * busy))
      });
    }
  });

  places.sort((a, b) => a.at - b.at);
  places.forEach((place, index) => {
    place.index = index;
    // The book: the first stop is worked five minutes in, and the running
    // time between stops is the road's own.
    place.due = 300 + index * 75;
  });

  return places;
}
