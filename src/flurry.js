// Letter particles: spawning, motion and tumbling.
// A letter's distance d runs from 1 (nearest) to config.depth (farthest).

import { MIXES } from "./config.js";
import { DEFAULT_FONT, ICONS, isIcon } from "./fonts.js";
import { fieldWidth, rand } from "./util.js";
import { Z_SCALE } from "./wind.js";

export const FALL = 36;          // still-air fall speed, world units a second
export const FADE = 1.2;         // seconds for a letter to fade out
const TAU = Math.PI * 2;
const MEAN_SCALE = 1.6;          // typical on-screen magnification across depths

export function createFlurry(config, wind, view, bank) {
  const letters = [];
  const air = { x: 0, y: 0, z: 0, swirl: 0 };
  let owed = 0;
  let departures = 0;            // letters leaving a second, smoothed
  let range = config.values.depth;
  let glyphs = [], cumulative = [];
  let faces = [DEFAULT_FONT];    // the loaded faces letters are drawn in

  // A lone face takes no random number.
  const pickFace = () => faces.length > 1 ? faces[Math.floor(Math.random() * faces.length)] : faces[0];

  function setMix() {
    const { mix } = config.values;
    const weights = Object.entries(typeof mix === "string" ? MIXES[mix] : mix);
    let sum = 0;
    glyphs = weights.map(([g]) => g);
    cumulative = weights.map(([, w]) => (sum += w));
  }

  // Icon faces draw from the icons; the rest draw letters from the mix.
  function pickGlyph(face) {
    if (isIcon(face)) return ICONS[Math.floor(Math.random() * ICONS.length)];
    const r = Math.random() * cumulative[cumulative.length - 1];
    const glyph = glyphs[cumulative.findIndex((c) => r < c)];
    return Math.random() < config.values.capitals ? glyph.toUpperCase() : glyph;
  }

  // Half extents of the snowfield at distance d; up and down it matches the view.
  const halfW = (d) => (fieldWidth(view) / 2) * (d / config.values.depth);
  const halfH = (d) => (view.height / 2) * (d / config.values.depth);
  // World margin that hides a whole glyph beyond the edge.
  const margin = () => config.values.minSize * 1.5;

  function spawn() {
    // Skewed toward the far side, so a few large letters pass in front of many small ones.
    const d = 1 + (config.values.depth - 1) * Math.pow(Math.random(), 0.65);
    const span = halfW(d) + margin();
    const face = pickFace();
    return {
      glyph: pickGlyph(face),
      face,
      tone: Math.random(),         // picks an ink where the sky has more than one
      x: rand(-span, span),
      y: -halfH(d) - margin() - rand(0, 40),
      d,
      vx: wind.mean, vy: FALL * config.values.fallSpeed, vd: 0,
      heft: rand(0.75, 1.3),       // relative fall speed
      drag: rand(0.35, 1.1),       // seconds to match the air
      roll: rand(0, TAU), pitch: rand(-0.9, 0.9), yaw: rand(-0.9, 0.9),
      vroll: rand(-0.6, 0.6), vpitch: rand(-1, 1), vyaw: rand(-1, 1),
      restless: Math.random(),     // how readily this letter flips right over
      fade: 1,
      dying: false,
    };
  }

  function move(p, dt) {
    const v = config.values;
    wind.sample(p.x, p.y, (p.d - 1) * Z_SCALE, air);

    // A tilted letter glides sideways and sinks more slowly.
    const sinPitch = Math.sin(p.pitch), sinYaw = Math.sin(p.yaw);
    const fall = FALL * v.fallSpeed * p.heft * (1 - 0.35 * sinPitch * sinPitch);
    const follow = 1 - Math.exp(-dt / p.drag);
    p.vx += (air.x + sinYaw * 22 * v.tumble - p.vx) * follow;
    // Updrafts fade out from mid-view to the top edge, so letters don't collect along it.
    const reach = Math.max(0, Math.min((p.y + halfH(p.d)) / halfH(p.d), 1));
    const lift = air.y < 0 ? air.y * reach ** 2 : air.y;
    p.vy += (lift + fall - p.vy) * follow;
    p.vd += (air.z / Z_SCALE + sinPitch * 0.08 * v.tumble - p.vd) * follow;

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.d += p.vd * dt;
    if (p.d < 1) { p.d = 1; p.vd = Math.abs(p.vd); }
    if (p.d > v.depth) { p.d = v.depth; p.vd = -Math.abs(p.vd); }

    // Roll follows the local swirl. Pitch and yaw are springs that settle face-on,
    // kicked by the air; a hard enough kick carries a letter right over.
    const slip = Math.hypot(air.x - p.vx, air.y - p.vy);
    const kick = v.tumble * (1.6 + Math.min(slip, 60) * 0.04) * Math.sqrt(dt);
    p.vroll += (air.swirl * 0.5 - p.vroll * 0.35) * dt + rand(-kick, kick) * 0.4;
    p.vpitch += (-2.6 * Math.sin(p.pitch) - p.vpitch * 0.7) * dt + rand(-kick, kick);
    p.vyaw += (-2.6 * Math.sin(p.yaw) - p.vyaw * 0.7) * dt + rand(-kick, kick);
    if (Math.random() < dt * 0.05 * v.tumble * p.restless) {
      const flip = (Math.random() < 0.5 ? -1 : 1) * rand(4, 6);
      if (Math.random() < 0.5) p.vpitch += flip; else p.vyaw += flip;
    }
    p.roll = (p.roll + p.vroll * dt) % TAU;
    p.pitch += p.vpitch * dt;
    p.yaw += p.vyaw * dt;

    // Wrap sideways so wind never empties the upwind side.
    const span = halfW(p.d) + margin();
    if (p.x > span) p.x -= span * 2;
    else if (p.x < -span) p.x += span * 2;
  }

  function step(dt) {
    if (dt <= 0) return;           // a first frame can take no time
    const { intensity, fallSpeed } = config.values;
    // `count` is for the letters in view; a field wider than the view holds more.
    const count = Math.round(config.values.count * (fieldWidth(view) / view.width));
    let living = 0;
    // Guests, lifted off a mound, ride along without counting toward `count`.
    for (const p of letters) if (!p.dying && !p.guest) living++;

    // A lowered cap fades the surplus out, picked at random to keep every depth populated.
    while (living > count) {
      const p = letters[Math.floor(Math.random() * letters.length)];
      if (!p.dying && !p.guest) { p.dying = true; living--; }
    }

    // At intensity 1, letters arrive as fast as they leave when the sky holds `count`.
    // Wind can sweep letters out sooner than falling would, so measured departures count too.
    const falling = view.height / (FALL * Math.max(fallSpeed, 0.2) * MEAN_SCALE);
    const lifetime = departures > 0 ? Math.min(falling, Math.max(living / departures, 4)) : falling;
    const rate = (intensity * count) / lifetime;
    owed = Math.min(owed + rate * dt, Math.max(2, rate * 0.25));
    while (owed >= 1) {
      owed -= 1;
      if (living < count) { letters.push(spawn()); living++; }
    }

    let left = 0;
    for (let i = letters.length - 1; i >= 0; i--) {
      const p = letters[i];
      const from = p.y;
      move(p, dt);
      if (p.dying) p.fade -= dt / FADE;
      // Letters leave only by the bottom; one blown over the top falls back in.
      const gone = p.fade <= 0 || p.y > halfH(p.d) + margin();
      // A letter that settles leaves the sky for the bank.
      const settled = !gone && !p.dying && bank?.catch(p, from);
      if (gone || settled) {
        if (!p.dying && !p.guest) left++;
        letters[i] = letters[letters.length - 1];
        letters.pop();
      }
    }
    departures += (left / dt - departures) * (1 - Math.exp(-dt / 10));
  }

  setMix();
  return {
    letters,
    step,
    adopt: (p) => letters.push(Object.assign(p, { guest: true })),
    // Empties the sky; arrivals start over at the pace of a fresh snowfall.
    clear() {
      letters.length = 0;
      owed = departures = 0;
    },
    reletter() {
      setMix();
      for (const p of letters) if (!isIcon(p.face)) p.glyph = pickGlyph(p.face);
    },
    // Redraws every letter, aloft or settled, in a face in use; text keeps its character.
    setFaces(names, settled) {
      if (names.join() === faces.join()) return;
      faces = names;
      for (const p of [...letters, ...settled]) {
        const wasIcon = isIcon(p.face);
        p.face = pickFace();
        if (isIcon(p.face) !== wasIcon) p.glyph = pickGlyph(p.face);
      }
    },
    // Move letters into a new depth range without shifting them on screen.
    redepth() {
      const next = config.values.depth;
      for (const p of letters) {
        const t = range > 1 ? (p.d - 1) / (range - 1) : Math.random();
        const d = 1 + (next - 1) * t;
        const scale = (range / p.d) * (d / next);
        p.x *= scale;
        p.y *= scale;
        p.d = d;
      }
      range = next;
    },
  };
}
