// The three units the service is worked by.
//
// They are not the same train: one gets away from a stop smartly, one starts
// slowly but pulls up hard, and the long one is heavy and steady with a brake
// that takes its time. `power` and `brake` scale the train's own rates, `rail`
// scales how loud its wheels are, `length` is how many metres of train there
// are, and `livery` is what the chase view paints it in.

export const UNITS = [
  {
    id: 'sprinter',
    name: 'Sprinter',
    note: 'brisk away from every stop',
    power: 1.15,
    brake: 1,
    rail: 0.95,
    length: 24,
    livery: {
      body: '#e9edf0',
      band: '#1b5e7a',
      doors: '#2a4d66',
      skirt: '#39434e'
    },
    desk: {
      desk: 0x39455c,
      deskTop: 0x28313f,
      panel: 0x121823,
      trim: 0x8e97a6,
      dialX: 0
    }
  },
  {
    id: 'diesel',
    name: 'Two-car diesel',
    note: 'slow away, sharp brakes',
    power: 0.78,
    brake: 1.35,
    rail: 1.35,
    length: 46,
    livery: {
      body: '#dfe3e6',
      band: '#8c2f2a',
      doors: '#7a2723',
      skirt: '#3b3a37'
    },
    desk: {
      desk: 0x4a4038,
      deskTop: 0x2f2823,
      panel: 0x1a1512,
      trim: 0xb59a6f,
      dialX: -0.34
    }
  },
  {
    id: 'electric',
    name: 'Long electric',
    note: 'heavy and steady, long brake',
    power: 0.95,
    brake: 0.8,
    rail: 0.85,
    length: 60,
    livery: {
      body: '#e6e9ec',
      band: '#26476b',
      doors: '#1e3a58',
      skirt: '#2f3a45'
    },
    desk: {
      desk: 0x2f3a3f,
      deskTop: 0x222a2e,
      panel: 0x101618,
      trim: 0x93a6a8,
      dialX: 0.3
    }
  }
];

/// The unit a run is worked by, by its id.
export const unitById = (id) => UNITS.find((unit) => unit.id === id) || UNITS[0];
