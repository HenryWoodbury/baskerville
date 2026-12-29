// Accumulation: letters settle into mounds at three depths, which pack down and then melt.
// Positions are screen px: `sx` from the center line, heights up from the bottom edge.

import { fieldWidth, rand } from "./util.js";
import { Z_SCALE } from "./wind.js";

const COLUMN = 8;                // width of one step in a mound's surface
const SETTLE = 0.25;             // seconds, the time constant for easing into place
const MELT = 0.8;                // px a second a tall mound sinks; a low one sinks half as fast
const PACK = 0.008;              // share of its height a full mound sheds a second by packing
const PACKABLE = 0.4;            // most a resting letter's height can shrink by packing
const MOST = 1500;               // resting letters before the mounds melt faster
const NUDGE = 0.35;              // farthest a landing letter shifts, as a share of its size
const SPIRE = 1.5;               // letter sizes above the ground beside it that make a spike
const PERCH = 1;                 // seconds a spike stands before it starts to crumble
const CRUMBLE = 1;               // seconds a spike takes to swing down
const KNOCK = 0.28;              // radians a landing spike can rock the letter under it
const STIFF = 60;                // spring pulling a rocking letter to rest
const DAMP = 5;                  // how fast the rocking dies away
const LIFT = 55;                 // air speed that carries a spike off its mound
const GRACE = 1;                 // seconds a lifted letter flies before it can land again
const PIVOT = 0.35;              // from a letter's center to its foot, as a share of its size
const SOAK = 2;                  // seconds to fade where a mound is already at its ceiling
const LET_GO = 0.8;              // how far through its swing an extreme spike breaks loose
const EXTREME = 1.1;             // letter sizes above the ground it leans to that break it loose
const ROLL = 4;                  // farthest a tumbling letter travels, in letter sizes
const PUSH = 2;                  // how fast a tumble speeds up sideways, in sizes a second squared
const GRAVITY = 600;             // px a second squared
const FASTEST = 240;             // px a second, the most a tumbling letter falls

// Near to far: height limit as a share of the view's shorter side, and surface rise per letter size.
const LAYERS = [
  { ceiling: 0.16, loft: 0.25 },
  { ceiling: 0.23, loft: 0.4 },
  { ceiling: 0.3, loft: 0.6 },
];

const TAU = Math.PI * 2;
const flat = (angle) => Math.round((angle * 2) / TAU) * (TAU / 2);  // the nearer flat side

export function createBank(config, view) {
  // From the shorter side, so a mound keeps its limit when a phone turns.
  const ceilingOf = (layer) => Math.min(view.width, view.height) * layer.ceiling;
  let range = config.values.depth;
  const layers = LAYERS.map((shape) => ({ ...shape, letters: [], columns: new Map(), peak: 0 }));
  const count = () => layers.reduce((sum, layer) => sum + layer.letters.length, 0);
  const scaleOf = (p) => config.values.depth / p.d;
  const columnOf = (x) => Math.floor(x / COLUMN);

  // Beyond the field's edge the ground carries on, so nothing sees a cliff there.
  const inField = (x) => {
    const edge = fieldWidth(view) / 2;
    return Math.max(-edge, Math.min(edge, x));
  };

  function level(layer, at, half) {
    const x = inField(at);
    let top = 0;
    for (let c = columnOf(x - half); c <= columnOf(x + half); c++) {
      top = Math.max(top, layer.columns.get(c) ?? 0);
    }
    return top;
  }

  function raise(layer, p) {
    const top = p.h + p.cap;
    for (let c = columnOf(p.sx - p.half); c <= columnOf(p.sx + p.half); c++) {
      if (top > (layer.columns.get(c) ?? 0)) layer.columns.set(c, top);
    }
    layer.peak = Math.max(layer.peak, top);
  }

  // The lowest spot within a nudge, the nearest one if several are alike.
  function hollow(layer, x, half, reach) {
    let best = x, low = level(layer, x, half);
    for (let off = COLUMN; off <= reach; off += COLUMN) {
      for (const next of [x - off, x + off]) {
        const height = level(layer, next, half);
        if (height < low - 2) { best = next; low = height; }
      }
    }
    return { x: best, height: low };
  }

  function layerAt(d) {
    const { depth } = config.values;
    const far = depth > 1 ? (d - 1) / (depth - 1) : 0;
    return layers[Math.min(layers.length - 1, Math.floor(far * layers.length))];
  }

  // Takes a falling letter that has just reached its mound; `from` is its last world y.
  function catchLetter(p, from) {
    if (!config.values.accumulation || p.airborne > 0) return false;
    const layer = layerAt(p.d);
    const s = scaleOf(p);
    const size = config.values.minSize * s;
    const half = size * 0.3, rise = size * layer.loft, foot = size * 0.25;
    const x = p.x * s;
    if (Math.abs(x) > fieldWidth(view) / 2) return false;
    const surface = view.height - level(layer, x, half);
    const bottom = view.height / 2 + p.y * s + foot;
    if (bottom < surface) return false;

    const spot = hollow(layer, x, half, size * NUDGE);
    const beside = Math.min(
      level(layer, spot.x - size * 3, half), level(layer, spot.x + size * 3, half),
    );
    const here = view.height - (view.height / 2 + p.y * s);
    // Every letter stops at a mound. One blown into its side, or that would make a spike,
    // perches where it is, then crumbles. One only over the ceiling settles and soaks in.
    const perched = view.height / 2 + from * s + foot > surface + rise ||
      spot.height - beside > size * SPIRE;
    const soaking = !perched && spot.height + rise > ceilingOf(layer);
    // Never a drop of more than half a letter, even beside a cliff.
    const h = perched ? here : Math.max(spot.height, level(layer, x, half) - size / 2) + foot;
    const sx = perched ? x : spot.x;
    const resting = Object.assign(p, {
      sx, h, half, size, cap: rise - foot, room: h * PACKABLE, offX: x - sx, offY: here - h,
      loose: perched, wait: PERCH, way: 0, swing: null, tumble: null, rock: null, soaking, guest: false,
    });
    layer.letters.push(resting);
    if (!perched && !soaking) raise(layer, resting);
    return true;
  }

  // Turns a letter about its foot from one angle to another, returning how far it moved.
  function pivot(p, from, to) {
    const r = p.size * PIVOT;
    const moved = {
      x: r * (Math.sin(to) - Math.sin(from)),
      h: r * (Math.cos(to) - Math.cos(from)),
      roll: to - from,
    };
    shift(p, moved);
    return moved;
  }

  function shift(p, { x, h, roll }) {
    p.sx = inField(p.sx + x);
    p.h += h;
    p.roll += roll;
  }

  // The highest settled letters under a spike, the one it stands on first.
  const under = (layer, p) => layer.letters
    .filter((q) => q !== p && !q.loose && !q.soaking && q.h < p.h &&
      Math.abs(q.sx - p.sx) <= p.size)
    .sort((a, b) => b.h - a.h)
    .slice(0, 3);

  // Sets a letter rocking; it comes to rest a little tilted, and sags if there is room.
  function knock(layer, q, way, force) {
    if (q.rock) return;
    const room = q.h - level(layer, q.sx + way * q.size * 0.7, q.half);
    const turn = way * force * rand(0.6, 1.2);
    q.rock = {
      angle: 0, speed: turn * Math.sqrt(STIFF), rest: turn * 0.4, riders: [],
      sag: Math.max(0, Math.min(room, q.size * 0.2)),
    };
  }

  function rock(p, dt) {
    const r = p.rock;
    r.speed += ((r.rest - r.angle) * STIFF - r.speed * DAMP) * dt;
    const next = r.angle + r.speed * dt;
    const sag = r.sag * (1 - Math.exp(-dt * 4));
    const moved = pivot(p, r.angle, next);
    r.angle = next;
    r.sag -= sag;
    p.h -= sag;
    moved.h -= sag;
    for (const rider of r.riders) shift(rider, moved);      // what stands on it goes too
    if (Math.abs(r.speed) < 0.02 && Math.abs(r.rest - next) < 0.01 && r.sag < 0.5) p.rock = null;
  }

  // The side away from what holds a spike up, which is the lower ground.
  function leanOf(layer, p) {
    const left = level(layer, p.sx - p.size, p.half), right = level(layer, p.sx + p.size, p.half);
    return Math.sign(left - right) || (p.tone < 0.5 ? -1 : 1);
  }

  // A spike swings down about its foot, speeding up as a fall does.
  function swing(p, dt) {
    const s = p.swing;
    const u = Math.min(1, (s.age + dt) / CRUMBLE);
    pivot(p, s.turn * (s.age / CRUMBLE) ** 2, s.turn * u * u);
    s.age += dt;
    return u;
  }

  // How far a spike stands above the ground it leans to, in letter sizes.
  const dropOf = (layer, p) => (p.h - level(layer, p.sx + p.way * p.size, p.half)) / p.size;

  const extreme = (layer, p) => {
    const drop = dropOf(layer, p);
    return drop > EXTREME || (drop > 0.5 && p.h + p.cap > ceilingOf(layer));
  };

  // Breaks a spike off mid-swing, keeping the speed and spin it has.
  function letGo(layer, p) {
    const { turn, age } = p.swing;
    const u = Math.min(1, age / CRUMBLE);
    const spin = (2 * Math.abs(turn) * u) / CRUMBLE, angle = Math.abs(turn) * u * u;
    const r = p.size * PIVOT;
    p.tumble = {
      across: r * Math.cos(angle) * spin, down: r * Math.sin(angle) * spin, spin, gone: 0,
    };
    p.swing = null;
    const [base] = under(layer, p);
    if (base) knock(layer, base, p.way, KNOCK / 2);
  }

  // Rolls downhill, falling to whatever is below; true once it has come to rest.
  function tumble(layer, p, dt) {
    const t = p.tumble;
    const push = PUSH * p.size * dt;
    t.across += push;
    t.spin += push / (p.size * PIVOT) / 2;
    const next = inField(p.sx + p.way * t.across * dt);
    const stuck = next === p.sx;
    t.gone += Math.abs(next - p.sx);
    p.sx = next;
    p.roll += p.way * t.spin * dt;

    const floor = level(layer, p.sx, p.half) + p.size * 0.25;
    if (p.h > floor) {
      t.down = Math.min(FASTEST, t.down + GRAVITY * dt);
      p.h = Math.max(floor, p.h - t.down * dt);      // only ever downward
    } else {
      t.down *= Math.exp(-dt * 4);                   // what it sinks into slows it
      p.h -= t.down * dt;
    }
    const downhill = level(layer, p.sx + p.way * p.size * 0.7, p.half) < p.h - p.size * 0.5;
    return stuck || t.gone > ROLL * p.size || (p.h <= floor && !downhill);
  }

  // Where it lands, the spike knocks the letters under it and rides the one it stands on.
  function land(layer, p) {
    const tumbled = p.tumble;
    p.swing = p.tumble = null;
    p.loose = false;
    if (tumbled) {
      p.room = Math.max(0, p.h) * PACKABLE;
      knock(layer, p, p.way, KNOCK);               // it rocks to a stop
    }
    p.soaking = p.h + p.cap > ceilingOf(layer);
    const [base, ...beside] = under(layer, p);
    if (!base) return knock(layer, p, p.way, KNOCK / 2);   // nothing to ride
    knock(layer, base, p.way, KNOCK);
    base.rock.riders.push(p);
    for (const q of beside) knock(layer, q, p.way, KNOCK / 2);
  }

  // A shove away from its support, or from below, carries a spike back into the air.
  const air = { x: 0, y: 0, z: 0, swirl: 0 };
  function lifted(layer, p, wind) {
    const s = scaleOf(p);
    p.x = p.sx / s;
    p.y = (view.height / 2 - p.h) / s;
    wind.sample(p.x, p.y, (p.d - 1) * Z_SCALE, air);
    const away = p.way || leanOf(layer, p);
    if (air.x * away < LIFT && -air.y < LIFT * 0.7) return false;
    Object.assign(p, {
      vx: air.x, vy: Math.min(air.y, 0) - 20, vd: 0, vroll: away * rand(1, 3),
      airborne: GRACE, loose: false, swing: null, tumble: null,
    });
    return true;
  }

  // Moves resting letters into a new depth range, keeping their place in it.
  function redepth() {
    const next = config.values.depth;
    for (const layer of layers) {
      for (const p of layer.letters) p.d = range > 1 ? 1 + ((next - 1) * (p.d - 1)) / (range - 1) : 1;
    }
    range = next;
  }

  // Returns the letters the wind has carried off.
  function step(dt, wind) {
    const carried = [];
    const { accumulation, minSize } = config.values;
    const excess = Math.max(0, count() - MOST) * 0.1;
    const ease = Math.exp(-dt / SETTLE);
    for (const layer of layers) {
      const fill = Math.min(1, layer.peak / ceilingOf(layer));
      const sink = (MELT * (fill > 0.5 ? 1 : 0.5) + excess) * dt;
      let kept = 0;
      for (const p of layer.letters) {
        const packed = Math.min(p.room, Math.max(0, p.h) * PACK * fill * dt);
        p.room -= packed;
        p.h -= packed + sink;
        if (p.loose && accumulation && wind && lifted(layer, p, wind)) {
          carried.push(p);
          continue;
        }
        const moving = p.swing || p.tumble;
        if (p.swing) {
          const u = swing(p, dt);
          if (!p.swing.held && u >= LET_GO) {
            if (extreme(layer, p)) letGo(layer, p);
            else p.swing.held = true;
          }
          if (p.swing && u === 1) land(layer, p);
        } else if (p.tumble) {
          if (tumble(layer, p, dt)) land(layer, p);
        } else if (p.loose && (p.wait -= dt) <= 0) {
          p.way = leanOf(layer, p);
          p.swing = { age: 0, turn: p.way * TAU / 4 };
        }
        if (p.rock && !moving) rock(p, dt);           // a landing starts rocking next step
        p.offX *= ease;
        p.offY *= ease;
        p.pitch = flat(p.pitch) + (p.pitch - flat(p.pitch)) * ease;
        p.yaw = flat(p.yaw) + (p.yaw - flat(p.yaw)) * ease;
        if (p.soaking) p.fade -= dt / SOAK;
        if (!accumulation) p.fade -= dt / 1.2;
        const gone = p.fade <= 0 || p.h < -minSize * scaleOf(p);
        if (!gone) layer.letters[kept++] = p;    // keeps landing order, which is drawing order
      }
      layer.letters.length = kept;
      layer.columns.clear();
      layer.peak = 0;
      for (const p of layer.letters) if (!p.soaking && !p.loose) raise(layer, p);
    }
    return carried;
  }

  // Sets world positions and returns mounds far to near; `behind` orders falling letters.
  function place() {
    const { depth } = config.values;
    return layers.map((layer, i) => {
      for (const p of layer.letters) {
        const s = scaleOf(p);
        p.x = (p.sx + p.offX) / s;
        p.y = (view.height / 2 - (p.h + p.offY)) / s;
      }
      const behind = 1 + ((depth - 1) * (i + 0.5)) / layers.length;
      return { behind, letters: layer.letters };
    }).reverse();
  }

  return { catch: catchLetter, step, place, count, redepth };
}
