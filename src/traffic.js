// The other trains on the line.
//
// Two units run the other way down the far road and pass the driver; one
// stands beyond the next signal on the driver's own road, which is what that
// signal is at danger for. The scene moves them and says when they are seen.

import * as THREE from 'three';
import { buildTrain } from './train.js';
import { UNITS } from './units.js';
import { ROUTE_LENGTH } from './route.js';

export function buildTraffic() {
  const group = new THREE.Group();

  const car = (unitIndex, lateral, backs) => {
    const unit = UNITS[unitIndex % UNITS.length];
    const model = buildTrain(unit);
    model.group.visible = false;
    group.add(model.group);
    return {
      model,
      unit,
      lateral,
      backs,
      distance: 0,
      standing: true,
      guard: null
    };
  };

  // The far road is the one on the right, and it is worked the other way.
  const passers = [car(1, 8.4, true), car(2, 8.4, true)];
  passers[0].distance = ROUTE_LENGTH * 0.45;
  passers[1].distance = ROUTE_LENGTH * 0.9;

  // The other units work the far road, the one on the other side of the
  // line: nothing stands on the rails the driver is driving on, so no train
  // is ever met head-on in the same four-foot.
  const ahead = car(0, 8.4, false);
  ahead.distance = 1450;
  const branch = car(2, 8.4, false);
  branch.distance = 1880;

  return { group, passers, ahead, branch };
}
