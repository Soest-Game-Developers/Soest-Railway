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
