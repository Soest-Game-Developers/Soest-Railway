# Soest Openbaar Vervoer

A browser train simulator of two Dutch railway lines out of Utrecht Centraal, and
of the town bus that works between the stations.

## Running it

It is a plain web page: open `index.html` through any static file server and it
runs. There is no build step, no package manager and nothing to install — every
file it needs, including the Three.js build, is in this folder.

## What you can do

- **Pick a road.** Both lines leave Utrecht over the same throat. The opening
  card chooses which road your service takes — the Soest road to Baarn, or the
  Schiphol road — and the signaller sets the points for it before you take the
  train. The other road leaves the station on its own viaduct.
- **Work a service.** Keep the booked times at each platform, open and shut the
  doors in the right order, take the guard's whistle for the right-away, and
  read the signals, the distant boards and the signaller's radio.
- **Choose the day.** The hour, the weather, the season and the day's event
  are picked with the service, and each changes the light, the crowd, the
  announcements and the extra workings on the line.
- **Work the crane.** Take the yard crane by hand at a goods yard: swing the
  jib out over the wagon, lower the spreader, lift the container and swing it
  back to the stack, one at a time, for more than the automatic handover pays.
- **Run the bus.** Take the town bus out on the road beside the line: stops,
  real-time boards, the day's book and the passengers waiting at each stop. The
  hour is picked with the service, so an evening or a night bus runs after dark
  with its headlamps on, its saloon lit, the stops lit and the boards glowing.
  At one station forecourt a late train is held for, its people crossing to the
  bus before the doors go shut.
- **Photograph it.** A photography mode from the pause card, and an admin
  camera over the whole map for a look at the railway from above.

## Controls

| Key | Does |
| --- | --- |
| W / S | power and brake |
| A / D | look left and right |
| Space | horn · Enter: service and right-away |
| E | emergency brake |
| F | doors |
| L | headlamps · W wipers |
| Q | answer the AWS alarm (the reverser when it is quiet) |
| H / B | high and low horn |
| G | guard's whistle · Y guard's panel · R radio |
| T | cab and outside view · C camera · 3 cab departures |
| M | the line map · P, Esc or the Pause button pauses · 7 help · U home |

At a goods yard the crane is worked by hand: A and D swing the jib out over
the wagon and back to the stack, W and S work the hoist, and the panel's button
lets the crane go back to the automatic handover.

Everything works by touch as well: the cab has its own buttons, the outside
view a pad, and every card is worked by tap.

## Layout

- `index.html` — the page, the import map and the stylesheet.
- `src/main.js` — the renderer, the camera and the frame loop.
- `src/scenes/` — the opening screen, the driving, the bus and the passenger
  challenge.
- `src/world.js`, `src/route.js` — the line, its stations, its country and its
  landmarks.
- `src/train.js`, `src/units.js` — the rolling stock.
- `src/audio.js` — every sound and the score, made with the Web Audio API.
- `vendor/three/` — Three.js r185, unmodified.
