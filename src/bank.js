// Accumulation: letters settle into mounds at three depths, which melt from below.
// Three rules move a resting letter: it falls if unsupported, rolls if the slope is too steep,
// and lifts if the wind beats its cling.
// Positions are screen px: `sx` from the center line, heights up from the bottom edge.

import { FADE, FALL } from "./flurry.js";
import { fieldWidth, rand } from "./util.js";
import { Z_SCALE } from "./wind.js";

const COLUMN = 8;                // width of one step in a mound's surface
const EASE = 0.25;               // seconds, the time constant for a letter to lie flat
const BEAT = 1;                  // seconds a letter clings if nothing hits it
// A slope is a letter's height above the ground one letter size to a side, in letter sizes.
const STEEP = [0.2, 1.4];        // slope that starts a roll, at stickiness 0 and 1
const STOP = 0.5;                // a roll ends below this share of the starting slope
const JOLT = 0.4;                // slope a hard landing knocks off what its neighbors can hold
const PIVOT = 0.35;              // a letter's rolling radius, as a share of its size
const LIFT = 200;                // air speed that carries an exposed letter off
const MELT = 0.8;                // px a second, scaled up steeply as a mound grows taller
const SPAN = 4;                  // smallest-letter sizes to each side that set a spot's height

// Near to far: melting height as a share of the view's shorter side, surface rise per letter size.
const LAYERS = [
  { meltHeight: 0.16, loft: 0.25 },
  { meltHeight: 0.23, loft: 0.4 },
  { meltHeight: 0.3, loft: 0.6 },
];

const flat = (angle) => Math.round(angle / Math.PI) * Math.PI;      // the nearer flat side

export function createBank(config, view) {
  let range = config.values.depth;
  const layers = LAYERS.map((shape) => ({ ...shape, letters: [], ground: new Map(), heightAt: () => 0 }));
  const count = () => layers.reduce((sum, layer) => sum + layer.letters.length, 0);
  const scaleOf = (p) => config.values.depth / p.d;
  const columnOf = (x) => Math.floor(x / COLUMN);
  // From the shorter side, so a mound keeps its height when a phone turns.
  const meltHeightOf = (layer) => Math.min(view.width, view.height) * layer.meltHeight;

  // The field's edges are walls: nothing beyond them reads as a cliff.
  const inField = (x) => {
    const edge = fieldWidth(view) / 2;
    return Math.max(-edge, Math.min(edge, x));
  };

  function level(ground, at, half) {
    const x = inField(at);
    let top = 0;
    for (let c = columnOf(x - half); c <= columnOf(x + half); c++) {
      top = Math.max(top, ground.get(c) ?? 0);
    }
    return top;
  }

  function raise(ground, p) {
    const top = p.h + p.cap;
    for (let c = columnOf(p.sx - p.half); c <= columnOf(p.sx + p.half); c++) {
      if (top > (ground.get(c) ?? 0)) ground.set(c, top);
    }
  }

  // A mound's height around a spot: its surface averaged over the field nearby.
  function averaged(ground) {
    const edge = fieldWidth(view) / 2;
    const first = columnOf(-edge), last = columnOf(edge);
    const sums = [0];
    for (let c = first; c <= last; c++) sums.push(sums[sums.length - 1] + (ground.get(c) ?? 0));
    const reach = Math.ceil((SPAN * config.values.minSize) / COLUMN);
    return (at) => {
      const c = columnOf(inField(at));
      const lo = Math.max(first, c - reach), hi = Math.min(last, c + reach);
      return (sums[hi - first + 1] - sums[lo - first]) / (hi - lo + 1);
    };
  }

  function layerAt(d) {
    const { depth } = config.values;
    const far = depth > 1 ? (d - 1) / (depth - 1) : 0;
    return layers[Math.min(layers.length - 1, Math.floor(far * layers.length))];
  }

  // A resting letter's measures, which follow its size on screen.
  function measures(p, layer) {
    const size = config.values.minSize * scaleOf(p);
    const foot = size * 0.25;
    return { size, half: size * 0.3, foot, cap: size * layer.loft - foot };
  }

  // Takes a falling letter that has reached its mound; `from` is its last world y.
  function catchLetter(p, from) {
    if (!config.values.accumulation) return false;
    if (p.guest && p.y <= from) return false;       // a lifted letter lands on the way down
    const layer = layerAt(p.d);
    const s = scaleOf(p);
    const sx = p.x * s;
    if (Math.abs(sx) > fieldWidth(view) / 2) return false;
    const h = view.height / 2 - p.y * s;
    const fit = measures(p, layer);
    if (h - fit.foot > level(layer.ground, sx, fit.half)) return false;

    const impact = Math.min(2, Math.hypot(p.vx, p.vy) / (FALL * p.heft));
    for (const q of layer.letters) {
      if (Math.abs(q.sx - sx) <= fit.size && Math.abs(q.h - h) <= fit.size) {
        q.jolt = Math.max(q.jolt, JOLT * impact);
        q.wait = 0;                               // a knock breaks its cling
      }
    }
    const landed = Object.assign(p, fit, {
      sx, h, wait: BEAT, jolt: 0, moving: false, way: 0, v: 0, vh: 0, guest: false,
    });
    layer.letters.push(landed);
    return true;
  }

  // Gravity is the falling snow's own: a speed to reach and the time taken to reach it.
  const terminal = (p) => FALL * scaleOf(p) * p.heft;
  const follow = (p, dt) => 1 - Math.exp(-dt / p.drag);

  // Rule 1: a letter falls to whatever is under it. It is never raised.
  function fall(p, floor, dt) {
    if (p.h - floor < COLUMN / 4) {                  // a hairline gap closes at once
      p.h = Math.min(p.h, floor);
      p.vh = 0;
      return;
    }
    p.vh += (terminal(p) - p.vh) * follow(p, dt);
    p.h = Math.max(floor, p.h - p.vh * dt);
  }

  const slope = (layer, p, way) =>
    (p.h - p.foot - level(layer.ground, p.sx + way * p.size, p.half)) / p.size;

  // Stickiness is the steepest slope a letter holds at rest.
  const repose = () => STEEP[0] + (STEEP[1] - STEEP[0]) * config.values.stickiness;

  // Rule 2: too steep a slope starts a letter rolling, and friction stops it.
  function tip(layer, p) {
    const left = slope(layer, p, -1), right = slope(layer, p, 1);
    if (Math.max(left, right) <= Math.max(repose() * STOP, repose() - p.jolt)) return;
    p.moving = true;
    p.way = Math.sign(right - left) || (p.tone < 0.5 ? -1 : 1);
    p.v = 0;
  }

  function roll(layer, p, dt) {
    if (p.h - p.foot - level(layer.ground, p.sx, p.half) < 1) {       // touching the ground
      const drop = slope(layer, p, p.way);
      const pull = (terminal(p) / p.drag) * (drop - repose() * STOP) / Math.hypot(1, drop);
      p.v += pull * dt - p.v * follow(p, dt);
    } else p.v -= p.v * follow(p, dt);
    const x = inField(p.sx + p.way * p.v * dt);
    if (p.v <= 0 || x === p.sx) {
      p.moving = false;
      p.v = 0;
      return;
    }
    p.roll += (x - p.sx) / (p.size * PIVOT);
    p.sx = x;
  }

  // Puts a resting letter at its place in the world, for the wind and the renderer.
  function locate(p) {
    const s = scaleOf(p);
    p.x = p.sx / s;
    p.y = (view.height / 2 - p.h) / s;
  }

  // Rule 3: the wind takes an exposed letter, unless higher ground shelters it.
  const air = { x: 0, y: 0, z: 0, swirl: 0 };
  function lifted(layer, p, wind) {
    locate(p);
    wind.sample(p.x, p.y, (p.d - 1) * Z_SCALE, air);
    const speed = Math.hypot(air.x, Math.min(air.y, 0));
    if (speed < LIFT) return false;
    const upwind = level(layer.ground, p.sx - Math.sign(air.x) * p.size, p.half);
    if (upwind > p.h + p.cap) return false;
    Object.assign(p, {                                  // it hops, as blown snow does
      vx: air.x, vy: Math.min(air.y, 0) - speed / 2, vd: 0, vroll: Math.sign(air.x) * rand(1, 3),
    });
    return true;
  }

  // Refits resting letters to a new depth range or letter size, each in its own mound.
  function refit() {
    const next = config.values.depth;
    layers.forEach((layer, i) => {
      for (const p of layer.letters) {
        // A flat range holds no places, so any depth in the mound's share will do.
        const far = range > 1 ? (p.d - 1) / (range - 1) : (i + Math.random()) / layers.length;
        p.d = 1 + (next - 1) * far;
        Object.assign(p, measures(p, layer));
      }
    });
    range = next;
  }

  // Rebuilds a mound's surface from the lowest letter up, dropping each onto those below.
  function support(layer, dt) {
    const ground = new Map();
    for (const p of [...layer.letters].sort((a, b) => a.h - b.h)) {
      fall(p, level(ground, p.sx, p.half) + p.foot, dt);
      if (!p.moving && p.vh === 0) raise(ground, p);    // only what has arrived holds others
    }
    layer.ground = ground;
    layer.heightAt = averaged(ground);
  }

  // Returns the letters the wind has carried off.
  function step(dt, wind) {
    const carried = [];
    const { accumulation } = config.values;
    const ease = Math.exp(-dt / EASE), calm = Math.exp(-dt / BEAT);
    for (const layer of layers) {
      for (const p of layer.letters) {
        const fill = layer.heightAt(p.sx) / meltHeightOf(layer);
        p.h -= MELT * (0.5 + (2 * fill) ** 4) * dt;
      }
      support(layer, dt);

      let kept = 0;
      for (const p of layer.letters) {
        p.wait -= dt;
        p.jolt *= calm;
        if (p.wait <= 0) {
          const exposed = p.h + p.cap >= level(layer.ground, p.sx, 0) - 1;
          if (exposed && accumulation && wind && lifted(layer, p, wind)) {
            carried.push(p);
            continue;
          }
          if (!p.moving) tip(layer, p);
          if (p.moving) roll(layer, p, dt);
        }
        p.pitch = flat(p.pitch) + (p.pitch - flat(p.pitch)) * ease;
        p.yaw = flat(p.yaw) + (p.yaw - flat(p.yaw)) * ease;
        if (!accumulation) p.fade -= dt / FADE;
        const gone = p.fade <= 0 || p.h < -p.size;
        if (!gone) layer.letters[kept++] = p;    // keeps landing order, which is drawing order
      }
      layer.letters.length = kept;
    }
    return carried;
  }

  // Empties the mounds.
  function clear() {
    for (const layer of layers) Object.assign(layer, { letters: [], ground: new Map(), heightAt: () => 0 });
  }

  // Sets world positions and returns mounds far to near; `behind` orders falling letters.
  function place() {
    const { depth } = config.values;
    return layers.map((layer, i) => {
      layer.letters.forEach(locate);
      const behind = 1 + ((depth - 1) * (i + 0.5)) / layers.length;
      return { behind, letters: layer.letters };
    }).reverse();
  }

  const letters = () => layers.flatMap((layer) => layer.letters);

  return { catch: catchLetter, step, place, count, refit, clear, letters };
}
