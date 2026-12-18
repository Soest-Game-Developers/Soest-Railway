# Soest Openbaar Vervoer

**Drive the railways and the town bus of the Gooi and the Randstad — right in
your browser.**

[![Play in your browser](https://img.shields.io/badge/play-online-1f3f7a?style=for-the-badge)](https://soest-game-developers.github.io/Soest-Railway/)

Soest Openbaar Vervoer is a browser-based public transport simulator built
around three Dutch railway lines out of Utrecht Centraal and the town bus that
works the road beside them. There is nothing to install and nothing to build:
every line of code, every sound and the whole Three.js renderer live in this
repository.

[![License: MIT](https://img.shields.io/badge/license-MIT-2f7d4a?style=flat)](#license)
[![Zero build](https://img.shields.io/badge/build-none-2f5d8a?style=flat)](https://soest-game-developers.github.io/Soest-Railway/)

## Play now

**https://soest-game-developers.github.io/Soest-Railway/**

Open it on a phone, a tablet or a computer. It works with the keyboard, the
mouse and by touch, and lays itself out for whichever screen you are on.

## The railway

- **Three lines out of Utrecht Centraal.** Take the Soest road to Baarn, the
  Schiphol road by way of Breukelen, or the coast line to Zandvoort aan Zee.
  Each has its own stations, its own curves and gradients, its own booked
  times, its own stock and its own landmarks — a tunnel, a stone viaduct, river
  crossings, level crossings and goods yards.
- **Real rolling stock, modern and historical.** Work the line with a Sprinter,
  a VIRM Intercity, a FLIRT, a Protos or an ICE 3, or take out one of the old
  units — Mat ’64, the Hondekop, Plan U, the Blauwe Engel diesels, an NS 1100
  with coaches, steam 23 or 65, or a rake of historical goods wagons. Couple a
  second unit in multiple for a longer, heavier train.
- **A working desk.** Power and brake the train against real gradients, ease
  off for distant boards and colour-light signals, answer the AWS, watch the
  traction current and the pantograph, work the guard’s dispatch and the
  doors, hold for a connection, read the signaller’s radio and take the
  banker on the climb.
- **A timetable to keep.** Every stop has a booked time, and punctuality is
  scored: on-time stops earn their bonus, early arrivals and missed stops cost
  points, and the results break it all down. The best runs, the run log and
  the driver’s record are kept on your device.
- **Days that are different.** Pick the hour, the season and the day’s event.
  The weather can be clear, raining, foggy, snowing or lying with autumn
  leaves; the year turns from spring to winter, the light changes with the
  hour, and event days dress the stations, fill the platforms and put extra
  workings on the line.
- **Freight and goods yards.** Take a goods working out with containers or
  coal, draw into a yard, work the dock on the ground frame and swing the
  crane by hand to load and unload the wagons.
- **Signalling by hand.** Open the signal box at the junction and set the
  points and signals yourself, or work a goods yard from its lineside ground
  frame; the train register and the signaller’s telephone keep the record.

## The town bus

The road beside the line is worked by a town bus with its own stops, its own
timetable and its own day’s book.

- Drive the route along the polder and the station forecourts, stopping at the
  marked bay with the doors on the right side.
- Call at the stops with the real-time boards, pick up passengers, sell fares
  on the ticket machine, answer the stop request and hold the bus for a late
  train arriving at a station.
- Work the rush, evening, night or holiday book, with a bus that runs after
  dark on headlamps and a lit saloon.
- Put the bus away at the depot past the last stop — draw into the bay, wash
  it, fuel it and leave it on the handbrake — for a clean finish to the day.

## Also in the game

- **Explore as a passenger.** A challenge of riding from one end of a line to
  the other on whatever service comes in, changing trains and not missing
  one.
- **Tutorial and free drive.** A guided first service that teaches the desk a
  step at a time, and a free drive with the line to itself.
- **Walk-round, help and driver’s cards.** A walk-round of the unit before
  taking charge, a help card that explains every part of the railway, the
  driver’s card for an event day, and badges for taking part.
- **Photo mode and free camera.** Frame the picture from a free camera with
  zoom, filters and depth of field, or fly over the whole line with the
  admin camera.
- **Announcements and sound.** Dutch and English station and bus
  announcements, the score and the sounds of the line, all made in the
  browser with the Web Audio API.
- **Phones, tablets and computers.** Every card and control works by tap,
  click and keyboard, and the layout adapts to the shape of the screen.

## Controls

The train and the bus share the same desk. Every action also has an on-screen
button, so the whole game works by touch.

| Key | Does |
| --- | --- |
| W / S | power and brake |
| A / D | look left and right · steer the bus |
| ↑ / ↓ / ← / → | choose on the cards · look and steer the bus |
| Space | horn · take the shutter in photo mode |
| Enter | start and confirm · take the service · hand over the desk |
| E | doors · emergency brake · take the next stop |
| F | doors on the train desk |
| Q | answer the AWS · turn the reverser |
| K | reset the AWS · work frozen points · clear the bus stop request |
| L | headlamps and lamps |
| V | wipers |
| C | cab light · swap the cab and outside view · change photo filter |
| G | guard’s whistle · guard’s panel on the train |
| Y | guard’s panel |
| R | answer the signaller’s radio · drive again on the results |
| H / B | high and low horn · home from the results |
| T | cab and outside view |
| U | home |
| M | the line map |
| Z | mute the sound |
| I | the day’s driver card |
| P, Esc | pause the run and close the cards |
| 7 | help |
| J | lineside ground frame at a goods yard · bus driver’s record |
| N | cycle the drive mode |

At a goods yard the crane is worked by hand: A and D swing the jib out over the
wagon and back to the stack, W and S work the hoist, and the panel’s button
lets the crane go back to the automatic handover. On the bus, P pauses, L
works the lamps, B is the handbrake, C swaps the view, E works the doors and K
clears a stop request.

## Run it locally

The game is plain HTML, CSS and ES modules, with Three.js vendored in the
repository. There is no package manager and no build step.

Serve the folder with any static file server and open it in a browser:

```sh
python3 -m http.server 8080
# then open http://localhost:8080
```

Opening `index.html` straight from disk may be refused by the browser’s module
security, so a local server is the reliable way to play.

## Project layout

| Path | What it is |
| --- | --- |
| `index.html` | The page, the import map and the entry module. |
| `src/main.js` | The renderer, the camera and the frame loop. |
| `src/scenes/` | The opening screen, driving, the town bus and the passenger challenge. |
| `src/world.js`, `src/route.js` | The lines, their stations, their country and their landmarks. |
| `src/train.js`, `src/units.js` | The rolling stock, modern and historical. |
| `src/bus.js`, `src/busroute.js`, `src/scenes/BusScene.js` | The town bus, its road, stops and depot. |
| `src/freight.js`, `src/banker.js`, `src/ploughcrew.js` | Goods yards, the banker and the snow crew. |
| `src/ui.js`, `styles/main.css` | The HUD, the cards and the styling. |
| `src/audio.js` | Every sound and the score, made with the Web Audio API. |
| `vendor/three/` | Three.js r185, unmodified. |
| `vendor/symbols.js` | The bundled Lucide symbol set for the HUD icons. |
| `assets/icon.png` | The game’s icon. |

## Contributing

Issues and pull requests are welcome. Keep the game zero-build: plain ES
modules loaded straight by the browser, with no bundler, no package manager and
no new runtime dependency. Everything the game needs should stay inside this
repository, including any dependency it imports.

## License

Released under the [MIT License](LICENSE).
