// Accumulation: letters settle into mounds at three depths, which pack down and then melt.
// Positions are screen px: `sx` from the center line, heights up from the bottom edge.

const COLUMN = 8;                // width of one step in a mound's surface
const SETTLE = 0.25;             // seconds, the time constant for easing into place
const MELT = 0.8;                  // px a second a tall mound sinks; a low one sinks half as fast
const PACK = 0.008;               // share of its height a full mound sheds a second by packing
const PACKABLE = 0.4;            // most a resting letter's height can shrink by packing
const MOST = 1500;               // resting letters before the mounds melt faster
const NUDGE = 0.35;              // farthest a landing letter shifts, as a share of its size
const SPIRE = 0.8;               // height over the ground beside it that sheds a letter

// Near to far: height limit as a share of the view, and surface rise per letter size.
const LAYERS = [
  { ceiling: 0.16, loft: 0.25 },
  { ceiling: 0.23, loft: 0.4 },
  { ceiling: 0.3, loft: 0.6 },
];

const TAU = Math.PI * 2;
const flat = (angle) => Math.round((angle * 2) / TAU) * (TAU / 2);  // the nearer flat side

export function createBank(config, view) {
  let range = config.values.depth;
  const layers = LAYERS.map((shape) => ({ ...shape, letters: [], columns: new Map(), peak: 0 }));
  const count = () => layers.reduce((sum, layer) => sum + layer.letters.length, 0);
  const scaleOf = (p) => config.values.depth / p.d;
  const columnOf = (x) => Math.floor(x / COLUMN);

  function level(layer, x, half) {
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
    if (!config.values.accumulation) return false;
    const layer = layerAt(p.d);
    const s = scaleOf(p);
    const size = config.values.minSize * s;
    const half = size * 0.3, rise = size * layer.loft, foot = size * 0.25;
    const x = p.x * s;
    if (Math.abs(x) > view.width / 2) return false;
    const surface = view.height - level(layer, x, half);
    const bottom = view.height / 2 + p.y * s + foot;
    // Crossing the surface, not merely under it, so letters already low fall on past.
    if (bottom < surface || view.height / 2 + from * s + foot > surface + rise) return false;

    // Mounds stay broad and under their ceiling: a letter too high up falls on past.
    const spot = hollow(layer, x, half, size * NUDGE);
    const beside = Math.min(
      level(layer, spot.x - size * 3, half), level(layer, spot.x + size * 3, half),
    );
    if (spot.height - beside > size * SPIRE) return false;
    if (spot.height + rise > view.height * layer.ceiling) return false;
    // Never a drop of more than half a letter, even beside a cliff.
    const h = Math.max(spot.height, level(layer, x, half) - size / 2) + foot;
    const resting = Object.assign(p, {
      sx: spot.x, h, half, cap: rise - foot, room: h * PACKABLE,
      offX: x - spot.x,
      offY: view.height - (view.height / 2 + p.y * s) - h,
    });
    layer.letters.push(resting);
    raise(layer, resting);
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

  function step(dt) {
    const { accumulation, minSize } = config.values;
    const excess = Math.max(0, count() - MOST) * 0.1;
    const ease = Math.exp(-dt / SETTLE);
    for (const layer of layers) {
      const ceiling = view.height * layer.ceiling;
      const fill = Math.min(1, layer.peak / ceiling);
      const sink = (MELT * (fill > 0.5 ? 1 : 0.5) + excess) * dt;
      let kept = 0;
      for (const p of layer.letters) {
        const packed = Math.min(p.room, Math.max(0, p.h) * PACK * fill * dt);
        p.room -= packed;
        p.h -= packed + sink;
        p.offX *= ease;
        p.offY *= ease;
        p.pitch = flat(p.pitch) + (p.pitch - flat(p.pitch)) * ease;
        p.yaw = flat(p.yaw) + (p.yaw - flat(p.yaw)) * ease;
        if (!accumulation) p.fade -= dt / 1.2;
        const gone = p.fade <= 0 || p.h < -minSize * scaleOf(p);
        if (!gone) layer.letters[kept++] = p;    // keeps landing order, which is drawing order
      }
      layer.letters.length = kept;
      layer.columns.clear();
      layer.peak = 0;
      for (const p of layer.letters) raise(layer, p);
    }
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
