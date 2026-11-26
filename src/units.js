// The three units the service is worked by — the Dutch ones on this line.
//
// They are not the same train: the Sprinter gets away from a stop smartly, the
// double-decker VIRM is heavy and steady with a long brake, and the FLIRT is
// light and quick. `power` and `brake` scale the train's own rates, `rail`
// scales how loud its wheels are, `length` is how many metres of train there
// are, `decks` is whether it is a double-decker, `livery` is what the chase
// view paints it in, `desk` is the cab the driver sits in and `saloon` is the
// interior seen through an open door.

export const UNITS = [
  {
    id: 'sprinter',
    name: 'Sprinter',
    note: 'brisk away from every stop',
    topSpeed: 87,
    seats: 240,
    power: 1.15,
    brake: 1.05,
    rail: 0.95,
    length: 50,
    decks: 1,
    livery: {
      body: '#f0c00d',
      band: '#1f3576',
      skirt: '#1f3576',
      doors: '#f0c00d',
      roof: 0x8d949c
    },
    desk: {
      wall: 0x2b3440,
      wallLight: 0x374253,
      ceiling: 0xd7d9d4,
      desk: 0x39455c,
      deskTop: 0x28313f,
      panel: 0x121823,
      trim: 0xd9c25a,
      dialX: 0
    },
    saloon: {
      light: '#f4e6bd',
      seat: '#2f4f8f',
      floor: '#6a6155'
    }
  },
  {
    id: 'virm',
    name: 'VIRM Intercity',
    note: 'heavy and steady, long brake',
    topSpeed: 99,
    seats: 580,
    power: 0.95,
    brake: 0.82,
    rail: 0.92,
    length: 62,
    decks: 2,
    livery: {
      body: '#f0c00d',
      band: '#1f3576',
      skirt: '#1f3576',
      doors: '#f0c00d',
      roof: 0x7f868f
    },
    desk: {
      wall: 0x1f2a3c,
      wallLight: 0x2a3648,
      ceiling: 0xcfd3d0,
      desk: 0x2e3a4a,
      deskTop: 0x222a36,
      panel: 0x101620,
      trim: 0xc8b76a,
      dialX: -0.3
    },
    saloon: {
      light: '#ffe9b0',
      seat: '#8c2f3a',
      floor: '#59524a'
    }
  },
  {
    id: 'flirt',
    name: 'FLIRT',
    note: 'light and quick on the stops',
    topSpeed: 99,
    seats: 280,
    power: 1.05,
    brake: 1.1,
    rail: 0.88,
    length: 47,
    decks: 1,
    livery: {
      body: '#e9edf0',
      band: '#1f4f8a',
      skirt: '#1f4f8a',
      doors: '#f0c00d',
      roof: 0x9aa3ad
    },
    desk: {
      wall: 0x35414b,
      wallLight: 0x42505c,
      ceiling: 0xdfe3e2,
      desk: 0x3c4a55,
      deskTop: 0x2b3740,
      panel: 0x131b21,
      trim: 0x9fb6c4,
      dialX: 0.3
    },
    saloon: {
      light: '#eaf4ff',
      seat: '#2a5aa0',
      floor: '#6c6f70'
    }
  },
  {
    id: 'protos',
    name: 'Protos',
    note: 'the Veluwe line’s own unit',
    topSpeed: 87,
    seats: 160,
    power: 1.0,
    brake: 1.15,
    rail: 0.9,
    length: 41,
    decks: 1,
    livery: {
      body: '#e9edf0',
      band: '#2f7a8a',
      skirt: '#2f7a8a',
      doors: '#f0c00d',
      roof: 0x9aa3ad
    },
    desk: {
      wall: 0x2f3a44,
      wallLight: 0x3a4752,
      ceiling: 0xd8dcdb,
      desk: 0x39454f,
      deskTop: 0x28313a,
      panel: 0x121820,
      trim: 0xa8c2c8,
      dialX: 0.2
    },
    saloon: {
      light: '#f2f0e2',
      seat: '#2f6f7a',
      floor: '#66625a'
    }
  },
  {
    id: 'freight',
    name: 'Freight set',
    note: 'the goods working',
    topSpeed: 62,
    seats: 0,
    power: 0.62,
    brake: 0.55,
    rail: 1.15,
    length: 118,
    decks: 1,
    livery: {
      body: '#6a6f75',
      band: '#3a4048',
      skirt: '#2a3038',
      doors: '#4a5058',
      roof: 0x6b7079
    },
    desk: {
      wall: 0x2b3038,
      wallLight: 0x363c44,
      ceiling: 0xbfc4c2,
      desk: 0x39404a,
      deskTop: 0x282e36,
      panel: 0x11161c,
      trim: 0x8a8f95,
      dialX: 0
    },
    saloon: {
      light: '#d8d6cc',
      seat: '#4a4f55',
      floor: '#5a5650'
    }
  }
];

/// The unit a run is worked by, by its id.
export const unitById = (id) => UNITS.find((unit) => unit.id === id) || UNITS[0];
