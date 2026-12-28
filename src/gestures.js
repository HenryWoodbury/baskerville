// Dragging the snow: across for wind, up or down for fall speed, around for eddy size.

import { SCHEMA } from "./config.js";

const STEP = 5;                  // px between samples, so jitter doesn't count as turning
const LINE_AFTER = 40;           // px of fairly straight travel before a drag is a line
const STRAIGHT = 0.9;            // least ratio of net travel to path travelled
const AXIS = 1.5;                // how far one axis must beat the other
const CIRCLE_TURN = 1.25 * Math.PI; // turning before a drag is a circle
const ROUNDNESS = 0.4;           // least ratio of a circle's short side to its long side
const REVERSAL = 0.75 * Math.PI; // a sharper turn than this is doubling back, not curving
const HOLD_MS = 500;             // a sideways drag held still this long calms the wind
const EDDY_PER_TURN = 1;         // eddy size for each turn after a circle is recognized
const WIND_PER_WIDTH = 5;        // strength for a swipe as long as the surface is wide
const FALL_PER_HEIGHT = 4;       // fall speed for a drag as long as the surface is tall

// Watches one drag's path and names it: null until clear, then "x", "y" or "circle".
function createStroke(x0, y0) {
  let x = x0, y = y0, path = 0, turn = 0, heading = null, kind = null;
  let left = x0, right = x0, top = y0, bottom = y0;

  // Returns the movement since the last sample, or null if too small to count.
  return function sample(nx, ny) {
    const dx = nx - x, dy = ny - y, length = Math.hypot(dx, dy);
    if (length < STEP) return null;
    const next = Math.atan2(dy, dx);
    let angle = heading === null ? 0 : Math.atan2(Math.sin(next - heading), Math.cos(next - heading));
    if (Math.abs(angle) > REVERSAL) angle = 0;
    x = nx; y = ny; heading = next; path += length; turn += angle;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);

    const wide = right - left, tall = bottom - top;
    const round = Math.min(wide, tall) >= ROUNDNESS * Math.max(wide, tall);
    // A circle starts out looking like a line, so a line can still become one.
    if (Math.abs(turn) >= CIRCLE_TURN && round) kind = "circle";
    else if (!kind) {
      const across = Math.abs(x - x0), down = Math.abs(y - y0), net = Math.hypot(across, down);
      if (net >= LINE_AFTER && net >= STRAIGHT * path) {
        if (across >= AXIS * down) kind = "x";
        else if (down >= AXIS * across) kind = "y";
      }
    }
    return { kind, dy, angle };
  };
}

const limit = (key, value) => Math.min(SCHEMA[key].max, Math.max(SCHEMA[key].min, value));
const toStep = (key, value) => +(Math.round(value / SCHEMA[key].step) * SCHEMA[key].step).toFixed(2);

export function attachGestures(surface, config) {
  let drag = null;

  // Unrounded values accumulate here, so slow drags still add up.
  function change(patch) {
    for (const [key, value] of Object.entries(patch)) drag.values[key] = limit(key, value);
    config.set(Object.fromEntries(
      Object.keys(patch).map((key) => [key, toStep(key, drag.values[key])]),
    ));
  }

  // Sideways measures from where the drag began.
  function swipe(across) {
    change({
      direction: Math.sign(across),
      wind: (Math.abs(across) / surface.clientWidth) * WIND_PER_WIDTH,
    });
    drag.hold = setTimeout(() => change({ wind: 0 }), HOLD_MS);
  }

  // Up-down and circles count movement after the drag is recognized.
  function slide(dy) {
    change({ fallSpeed: drag.values.fallSpeed + (dy / surface.clientHeight) * FALL_PER_HEIGHT });
  }

  function circle(angle) {
    drag.turned += angle;
    const turns = Math.abs(drag.turned) / (2 * Math.PI);
    change({ eddySize: SCHEMA.eddySize.min + turns * EDDY_PER_TURN });
  }

  function recognize(kind) {
    if (drag.kind) change(drag.before);        // a line that turned out to be a circle
    Object.assign(drag, { kind, before: { ...drag.values }, turned: 0 });
  }

  function move(e) {
    if (e.pointerId !== drag?.id) return;
    const step = drag.sample(e.clientX, e.clientY);
    if (!step) return;
    clearTimeout(drag.hold);
    const { kind, dy, angle } = step;
    const fresh = kind !== drag.kind;
    if (fresh) recognize(kind);
    if (kind === "x") swipe(e.clientX - drag.x0);
    else if (kind === "y" && !fresh) slide(dy);
    else if (kind === "circle" && !fresh) circle(angle);
  }

  function end(e) {
    if (e.pointerId !== drag?.id) return;
    clearTimeout(drag.hold);
    drag = null;
  }

  surface.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    clearTimeout(drag?.hold);
    const { direction, wind, fallSpeed, eddySize } = config.values;
    drag = {
      id: e.pointerId,
      x0: e.clientX,
      sample: createStroke(e.clientX, e.clientY),
      kind: null,
      values: { direction, wind, fallSpeed, eddySize },
    };
    // Keeps the drag when it leaves the window; a synthetic pointer can't be captured.
    try { surface.setPointerCapture(e.pointerId); } catch {}
  });
  surface.addEventListener("pointermove", move);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    surface.addEventListener(type, end);
  }
}
