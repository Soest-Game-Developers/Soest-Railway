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
    shape: 'aero',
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
    shape: 'aero',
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
    shape: 'aero',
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
    shape: 'aero',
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
    note: 'the goods working, on an orange diesel',
    topSpeed: 62,
    seats: 0,
    power: 0.62,
    brake: 0.55,
    rail: 1.15,
    length: 118,
    decks: 1,
    // A diesel locomotive with its container flats behind it: no pantograph on
    // the wire, no coaches, just the boxes riding the bogies.
    electric: false,
    loco: true,
    locoLength: 20,
    flats: 4,
    shape: 'aero',
    chevron: true,
    livery: {
      body: '#e2662c',
      band: '#f2f1ec',
      skirt: '#f2f1ec',
      doors: '#c9521f',
      roof: 0x4a4f56,
      face: '#e2662c'
    },
    desk: {
      wall: 0x2b3038,
      wallLight: 0x363c44,
      ceiling: 0xbfc4c2,
      desk: 0x39404a,
      deskTop: 0x282e36,
      panel: 0x11161c,
      trim: 0xd97a2a,
      dialX: 0
    },
    saloon: {
      light: '#d8d6cc',
      seat: '#4a4f55',
      floor: '#5a5650'
    }
  },

  // --- the historical pack ------------------------------------------------
  // The old Dutch stock the railway runs on: each is built from the same
  // pieces as the modern units, with its own livery, its own cab desk, its own
  // saloon and its own character on the rail. `electric` is whether it draws
  // from the wire, `shape` a rounded nose, `loco` a locomotive with coaches
  // behind it and `wagons` a rake that carries no one.
  {
    id: 'mat64v',
    historical: true,
    name: 'Mat ’64 · Plan V',
    note: 'the two-car that pulls away smartly',
    topSpeed: 87,
    seats: 190,
    power: 1.12,
    brake: 1.0,
    rail: 1.05,
    length: 50,
    decks: 1,
    shape: 'rounded',
    livery: {
      body: '#f0c00d',
      band: '#1f3576',
      skirt: '#2a3548',
      doors: '#1f3576',
      roof: 0x8f979e,
      face: '#f0c00d'
    },
    desk: {
      wall: 0x33404a,
      wallLight: 0x3f4d59,
      ceiling: 0xd9dcd6,
      desk: 0x2f3a44,
      deskTop: 0x232c34,
      panel: 0x141a20,
      trim: 0xc9b25c,
      dialX: 0
    },
    saloon: {
      light: '#f6e7b6',
      seat: '#2f5f8f',
      floor: '#5f5a4f'
    }
  },
  {
    id: 'mat64t',
    historical: true,
    name: 'Mat ’64 · Plan T',
    note: 'the long four-car of the old fleet',
    topSpeed: 87,
    seats: 340,
    power: 1.0,
    brake: 0.95,
    rail: 1.08,
    length: 74,
    decks: 1,
    shape: 'rounded',
    livery: {
      body: '#f0c00d',
      band: '#1f3576',
      skirt: '#2a3548',
      doors: '#1f3576',
      roof: 0x8b9395,
      face: '#f0c00d'
    },
    desk: {
      wall: 0x303c46,
      wallLight: 0x3c4a55,
      ceiling: 0xd4d7d1,
      desk: 0x2c3741,
      deskTop: 0x202830,
      panel: 0x131a1f,
      trim: 0xc4ad58,
      dialX: -0.2
    },
    saloon: {
      light: '#f4e4b0',
      seat: '#2b5a88',
      floor: '#5d584d'
    }
  },
  {
    id: 'hondekop',
    historical: true,
    name: 'Hondekop · Mat ’54',
    note: 'the rounded nose of the old intercity',
    topSpeed: 87,
    seats: 280,
    power: 0.92,
    brake: 0.9,
    rail: 1.1,
    length: 72,
    decks: 1,
    shape: 'rounded',
    livery: {
      body: '#f0c00d',
      band: '#1f3576',
      skirt: '#22304a',
      doors: '#1f3576',
      roof: 0x8a9299,
      face: '#f0c00d'
    },
    desk: {
      wall: 0x3a3327,
      wallLight: 0x4a4234,
      ceiling: 0xe2ddcd,
      desk: 0x4a3f30,
      deskTop: 0x342c22,
      panel: 0x15120d,
      trim: 0xd8c07a,
      dialX: 0.2
    },
    saloon: {
      light: '#ffeab4',
      seat: '#6d3a34',
      floor: '#6a5f4d'
    }
  },
  {
    id: 'planu',
    historical: true,
    name: 'Plan U · Mat ’62',
    note: 'one small car on its own',
    topSpeed: 75,
    seats: 80,
    power: 1.05,
    brake: 1.12,
    rail: 0.98,
    length: 26,
    decks: 1,
    livery: {
      body: '#3f5f4a',
      band: '#e6dfc8',
      skirt: '#2b3a30',
      doors: '#e6dfc8',
      roof: 0x8e948d,
      face: '#3f5f4a'
    },
    desk: {
      wall: 0x2f3a33,
      wallLight: 0x3b4a40,
      ceiling: 0xd7dad0,
      desk: 0x37423a,
      deskTop: 0x28312b,
      panel: 0x121813,
      trim: 0xbfa86a,
      dialX: 0.3
    },
    saloon: {
      light: '#f2ecc9',
      seat: '#3f6b4a',
      floor: '#5c5b4e'
    }
  },
  {
    id: 'de1',
    historical: true,
    name: 'DE1 · Blauwe Engel',
    note: 'the diesel car that rumbles away',
    topSpeed: 60,
    seats: 72,
    power: 0.85,
    brake: 1.2,
    rail: 1.25,
    length: 22,
    decks: 1,
    electric: false,
    shape: 'rounded',
    livery: {
      body: '#2f5f96',
      band: '#e8e2cd',
      skirt: '#22304a',
      doors: '#e8e2cd',
      roof: 0x7f868f,
      face: '#2f5f96'
    },
    desk: {
      wall: 0x2b3340,
      wallLight: 0x374253,
      ceiling: 0xd6d9d2,
      desk: 0x333c48,
      deskTop: 0x252c36,
      panel: 0x12171e,
      trim: 0xb8b2a0,
      dialX: 0
    },
    saloon: {
      light: '#f0e6c4',
      seat: '#3a4f6a',
      floor: '#585449'
    }
  },
  {
    id: 'de2',
    historical: true,
    name: 'DE2 · Blauwe Engel',
    note: 'two diesel cars working together',
    topSpeed: 75,
    seats: 140,
    power: 0.9,
    brake: 1.1,
    rail: 1.28,
    length: 44,
    decks: 1,
    electric: false,
    shape: 'rounded',
    livery: {
      body: '#2f5f96',
      band: '#e8e2cd',
      skirt: '#22304a',
      doors: '#e8e2cd',
      roof: 0x7f868f,
      face: '#2f5f96'
    },
    desk: {
      wall: 0x2b3340,
      wallLight: 0x374253,
      ceiling: 0xd6d9d2,
      desk: 0x333c48,
      deskTop: 0x252c36,
      panel: 0x12171e,
      trim: 0xb8b2a0,
      dialX: -0.3
    },
    saloon: {
      light: '#f0e6c4',
      seat: '#3a4f6a',
      floor: '#585449'
    }
  },
  {
    id: 'locomotive',
    historical: true,
    name: 'NS 1100 with coaches',
    note: 'the old electric and its coaches',
    topSpeed: 75,
    seats: 180,
    power: 1.02,
    brake: 0.86,
    rail: 1.15,
    length: 68,
    decks: 1,
    loco: true,
    locoLength: 15,
    livery: {
      body: '#3c4f6a',
      band: '#e6dfc8',
      skirt: '#22304a',
      doors: '#e6dfc8',
      roof: 0x7f868f,
      face: '#f0c00d'
    },
    desk: {
      wall: 0x2a3340,
      wallLight: 0x36414f,
      ceiling: 0xd3d7d2,
      desk: 0x323c48,
      deskTop: 0x242b34,
      panel: 0x11161c,
      trim: 0xc0a862,
      dialX: 0.1
    },
    saloon: {
      light: '#f3e7c2',
      seat: '#3f4a5a',
      floor: '#5a564c'
    }
  },
  {
    id: 'goodsrake',
    historical: true,
    name: 'Historical goods rake',
    note: 'the old wagons on the goods road',
    topSpeed: 50,
    seats: 0,
    power: 0.58,
    brake: 0.52,
    rail: 1.2,
    length: 96,
    decks: 1,
    wagons: true,
    livery: {
      body: '#5f584c',
      band: '#3c372e',
      skirt: '#2a2620',
      doors: '#4a4438',
      roof: 0x6a665c
    },
    desk: {
      wall: 0x2b2721,
      wallLight: 0x363029,
      ceiling: 0xc0bab0,
      desk: 0x39332b,
      deskTop: 0x28231d,
      panel: 0x121010,
      trim: 0x8a8578,
      dialX: 0
    },
    saloon: {
      light: '#d8d2c4',
      seat: '#4a4438',
      floor: '#57524a'
    }
  },

  // --- the sneltrein ------------------------------------------------------
  // The high-speed set: streamlined, white with its red band, and the only
  // unit on the line that runs to 300 km/h.
  {
    id: 'ice',
    name: 'ICE 3 · sneltrein',
    note: 'the high-speed set, 186 mph',
    topSpeed: 186,
    seats: 430,
    power: 1.35,
    brake: 1.1,
    rail: 1.0,
    length: 62,
    decks: 1,
    shape: 'aero',
    livery: {
      body: '#f2f4f6',
      band: '#b3121f',
      skirt: '#d5d2cc',
      doors: '#b3121f',
      roof: 0xa9aeb3,
      face: '#f2f4f6'
    },
    desk: {
      wall: 0x2a3038,
      wallLight: 0x353d47,
      ceiling: 0xdfe3e6,
      desk: 0x303844,
      deskTop: 0x222932,
      panel: 0x10161d,
      trim: 0xb3121f,
      dialX: 0
    },
    saloon: {
      light: '#f6f9fc',
      seat: '#2f4a6a',
      floor: '#6a6f75'
    }
  },

  // --- the steam engines --------------------------------------------------
  // The old engines, with the coaches behind them: a boiler on its frames, a
  // chimney and a dome on top, the cab at the back and a column of steam
  // off the chimney while they work.
  {
    id: 'stoom-23',
    name: 'Steam 23 · charter',
    note: 'the green engine on a charter',
    topSpeed: 60,
    seats: 210,
    power: 0.82,
    brake: 0.72,
    rail: 1.25,
    length: 72,
    decks: 1,
    electric: false,
    steam: true,
    loco: true,
    locoLength: 14,
    historical: true,
    livery: {
      body: '#22302a',
      band: '#8a2a22',
      skirt: '#141a18',
      doors: '#8a2a22',
      roof: 0x2a3034,
      face: '#22302a'
    },
    desk: {
      wall: 0x2b2620,
      wallLight: 0x37302a,
      ceiling: 0xd8d2c4,
      desk: 0x4a3b2a,
      deskTop: 0x33291d,
      panel: 0x15110c,
      trim: 0xc9a24a,
      dialX: 0
    },
    saloon: {
      light: '#ffe6b0',
      seat: '#6d2a22',
      floor: '#5a4a38'
    }
  },
  {
    id: 'stoom-65',
    name: 'Steam 65 · museum',
    note: 'the black engine with its rake',
    topSpeed: 55,
    seats: 180,
    power: 0.74,
    brake: 0.68,
    rail: 1.3,
    length: 70,
    decks: 1,
    electric: false,
    steam: true,
    loco: true,
    locoLength: 14,
    historical: true,
    livery: {
      body: '#1b1f22',
      band: '#7a2028',
      skirt: '#0f1214',
      doors: '#7a2028',
      roof: 0x23272a,
      face: '#1b1f22'
    },
    desk: {
      wall: 0x23201c,
      wallLight: 0x2e2a24,
      ceiling: 0xd2ccc0,
      desk: 0x43382a,
      deskTop: 0x2b2419,
      panel: 0x12100b,
      trim: 0xc9a24a,
      dialX: -0.2
    },
    saloon: {
      light: '#ffe0a8',
      seat: '#5a2320',
      floor: '#544736'
    }
  }
];

/// The unit a run is worked by, by its id.
export const unitById = (id) => UNITS.find((unit) => unit.id === id) || UNITS[0];
