// The snow: the air, the falling letters and the mounds, stepped together.

import { createBank } from "./bank.js";
import { createFlurry } from "./flurry.js";
import { fieldWidth } from "./util.js";
import { createWind, Z_SCALE } from "./wind.js";

export function createWorld(config, view, wind = createWind(config)) {
  const bank = createBank(config, view);
  const flurry = createFlurry(config, wind, view, bank);

  // Letters already aloft or settled follow the settings that shape them.
  config.subscribe((values, changed) => {
    if (changed.has("mix") || changed.has("capitals")) flurry.reletter();
    if (changed.has("depth")) flurry.redepth();
    if (changed.has("depth") || changed.has("minSize")) bank.refit();
  });

  // Returns the letters the wind has carried off the mounds.
  function step(dt) {
    const bounds = {
      halfW: fieldWidth(view) / 2,
      halfH: view.height / 2,
      depth: (config.values.depth - 1) * Z_SCALE,
    };
    wind.step?.(dt, bounds);
    flurry.step(dt);
    const carried = bank.step(dt, wind);
    carried.forEach(flurry.adopt);
    return carried;
  }

  // Back to the first moment of the snowfall: an empty sky over bare ground.
  function restart() {
    flurry.clear();
    bank.clear();
  }

  // Takes faces that are ready to draw.
  const setFaces = (names) => flurry.setFaces(names, bank.letters());

  return { bank, flurry, step, restart, setFaces };
}
