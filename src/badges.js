// The festival badges: what the driver has done on the event days, kept on the
// device beside the driver's record.
//
// There are three of them. One is for calling at every station of the line on an
// event day, one for a photograph of a working at each of them, and one for
// bringing an old unit cleanly to a stand at a platform. The first two are kept
// as the stations they have been earned at, so the record card can say how far
// along they are as well as whether they are in.

const KEY = 'soest-railway-badges';

/// The three badges, in the order the record card lists them.
export const BADGES = [
  {
    id: 'stops',
    name: 'Every stop of the day',
    note: 'Called at every station on an event day.'
  },
  {
    id: 'photos',
    name: 'Photographer of the line',
    note: 'A photograph of a working at every station.'
  },
  {
    id: 'clean',
    name: 'Clean into the platform',
    note: 'An old unit brought to a stand at the mark.'
  }
];

function names(value) {
  return Array.isArray(value)
    ? value.filter((entry) => typeof entry === 'string' && entry)
    : [];
}

function read() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    return {
      stops: names(stored.stops),
      photos: names(stored.photos),
      clean: Math.max(0, Number(stored.clean) || 0)
    };
  } catch {
    return { stops: [], photos: [], clean: 0 };
  }
}

function write(book) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    // A device that refuses storage still plays the game.
  }
  return book;
}

/// The badges as the device keeps them.
export function badgeBook() {
  return read();
}

/// A station called at on an event day.
export function noteStop(station) {
  const book = read();
  if (!station || book.stops.includes(station)) return book;
  book.stops.push(station);
  return write(book);
}

/// A working photographed at a station.
export function notePhotograph(station) {
  const book = read();
  if (!station || book.photos.includes(station)) return book;
  book.photos.push(station);
  return write(book);
}

/// An old unit brought cleanly to a stand at a platform.
export function noteCleanArrival() {
  const book = read();
  book.clean += 1;
  return write(book);
}

/// The three badges with what has been done towards each of them: `stations`
/// is the line being worked, which is what every station means.
export function badgeRows(stations) {
  const book = read();
  const line = (stations || [])
    .map((station) => (station && station.name) || station)
    .filter(Boolean);
  const goal = Math.max(1, line.length);
  const counted = (list) => line.filter((name) => list.includes(name)).length;

  const stops = counted(book.stops);
  const photos = counted(book.photos);

  return [
    {
      id: BADGES[0].id,
      name: BADGES[0].name,
      note: BADGES[0].note,
      done: stops,
      goal,
      earned: line.length > 0 && stops >= goal
    },
    {
      id: BADGES[1].id,
      name: BADGES[1].name,
      note: BADGES[1].note,
      done: photos,
      goal,
      earned: line.length > 0 && photos >= goal
    },
    {
      id: BADGES[2].id,
      name: BADGES[2].name,
      note: BADGES[2].note,
      done: Math.min(book.clean, 1),
      goal: 1,
      earned: book.clean > 0
    }
  ];
}
