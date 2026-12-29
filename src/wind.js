// The air: mean wind with gusts, curl-noise turbulence and a few wandering eddies.
// World units are CSS pixels at the farthest plane; x right, y down, z toward the far side.

import { CURRENTS } from "./config.js";
import { noise3 } from "./noise.js";
import { rand } from "./util.js";

export const Z_SCALE = 220; // world units of air per unit of letter distance
const DRIFT = 34;          // mean wind speed at strength 1
const EDDY_SCALE = 260;    // size of the large turbulent swirls

export function createWind(config) {
  const vortices = [];
  let time = 0;
  let carried = 0;         // downwind drift of the turbulence, per unit of eddy size
  let mean = 0;
  let force = 0;           // current wind strength
  // Profile eases toward the chosen current so switching never jolts the sky.
  const profile = { ...CURRENTS[config.values.current] };

  function newVortex(bounds, born) {
    const life = rand(7, 18);
    return {
      x: rand(-bounds.halfW, bounds.halfW),
      y: rand(-bounds.halfH, bounds.halfH),
      z: rand(0, bounds.depth),
      radius: rand(70, 170),
      turn: Math.random() < 0.5 ? -1 : 1,
      power: rand(0.6, 1.2),
      life,
      age: born ? rand(0, life) : 0,
      envelope: 0,
    };
  }

  function step(dt, bounds) {
    const v = config.values;
    const target = CURRENTS[v.current];
    const ease = 1 - Math.exp(-dt / 2);
    for (const key in profile) profile[key] += (target[key] - profile[key]) * ease;

    time += dt;
    const sway = noise3(time * 0.16, 7.3, 1.1) * 1.6 + noise3(time * 0.55, 3.7, 9.2) * 0.5;
    const gust = sway + (sway ** 3 - sway) * profile.sharp;  // cubing flattens the lulls
    force = v.wind;
    mean = DRIFT * force * (v.direction * profile.drift + gust * profile.gust);
    carried += (mean * dt) / v.eddySize;

    const wanted = target.vortices;
    while (vortices.length < wanted) vortices.push(newVortex(bounds, time < 1));
    for (let i = vortices.length - 1; i >= 0; i--) {
      const e = vortices[i];
      e.age += dt;
      e.x += mean * dt;
      const span = bounds.halfW + e.radius * profile.reach * v.eddySize * 2;
      if (e.x > span) e.x -= span * 2;
      else if (e.x < -span) e.x += span * 2;
      e.y += 9 * v.fallSpeed * dt;
      if (e.age >= e.life) {
        if (vortices.length > wanted) vortices.splice(i, 1);
        else vortices[i] = newVortex(bounds, false);
        continue;
      }
      e.envelope = Math.sin((Math.PI * e.age) / e.life);
    }
  }

  // Writes air velocity at a point into out.{x,y,z} and local swirl into out.swirl.
  function sample(x, y, z, out) {
    const v = config.values;
    let vx = mean, vy = 0, vz = 0, swirl = 0;

    let scale = EDDY_SCALE * v.eddySize;
    let strength = profile.turbulence * force;
    for (let octave = 0; octave < 2; octave++) {
      const px = (x - carried * v.eddySize) / scale, py = y / scale, pz = z / scale;
      const t = time * (octave ? 0.22 : 0.09);
      const h = 0.12;
      // Curl of the potential (0, b, a): divergence-free, so letters circle instead of bunching.
      const a = (dx, dy) => noise3(px + dx, py + dy, pz + t);
      const b = (dx, dz) => noise3(px + dx + 31.4, py + t + 47.2, pz + dz);
      const axp = a(h, 0), axm = a(-h, 0), ayp = a(0, h), aym = a(0, -h);
      const bxp = b(h, 0), bxm = b(-h, 0), bzp = b(0, h), bzm = b(0, -h);
      const k = strength / (2 * h);
      vx += (ayp - aym - (bzp - bzm)) * k;
      vy -= (axp - axm) * k;
      vz += (bxp - bxm) * k;
      // Vorticity about the view axis, from the same samples.
      swirl -= (axp + axm + ayp + aym - 4 * a(0, 0)) * (strength / (h * h * scale));
      scale *= 0.42;
      strength *= 0.55;
    }

    for (const e of vortices) {
      const radius = e.radius * profile.reach * v.eddySize;
      const dx = x - e.x, dy = y - e.y, dz = (z - e.z) * 0.6;
      const r2 = (dx * dx + dy * dy + dz * dz) / (radius * radius);
      if (r2 > 9) continue;
      // Solid-body core, fading smoothly outside the radius.
      const omega = (e.turn * e.power * e.envelope * profile.spin * force * 1.65 *
        Math.exp(-r2 * 0.5)) / radius;
      vx -= dy * omega;
      vy += dx * omega - profile.updraft * e.envelope * Math.exp(-r2) * force;
      swirl += omega * (2 - (dx * dx + dy * dy) / (radius * radius));
    }

    out.x = vx;
    out.y = vy;
    out.z = vz;
    out.swirl = swirl;
  }

  return { step, sample, get mean() { return mean; } };
}
