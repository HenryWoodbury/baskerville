import { reseed } from "./seed.js";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createBank } from "../src/bank.js";
import { createConfig } from "../src/config.js";
import { createFlurry } from "../src/flurry.js";
import { createWind, Z_SCALE } from "../src/wind.js";

const view = { width: 1400, height: 800 };
const DT = 1 / Number(process.env.FPS ?? 30);
const still = {
  mean: 0,
  sample: (x, y, z, out) => Object.assign(out, { x: 0, y: 0, z: 0, swirl: 0 }),
};

beforeEach(reseed);

function snow(settings, size = view, wind = still) {
  const config = createConfig({ accumulation: true, ...settings });
  const bank = createBank(config, size);
  const flurry = createFlurry(config, wind, size, bank);
  const bounds = { halfW: size.width / 2, halfH: size.height / 2, depth: 2.2 * Z_SCALE };
  let lifts = 0;
  const run = (seconds, each) => {
    for (let t = 0; t < seconds - DT / 2; t += DT) {
      wind.step?.(DT, bounds);
      flurry.step(DT);
      const carried = bank.step(DT, wind);
      carried.forEach(flurry.adopt);
      lifts += carried.length;
      each?.();
    }
  };
  return { config, bank, flurry, run, lifts: () => lifts };
}

const all = (bank) => bank.place().flatMap(({ letters }) => letters);

// The surface of a mound, from its resting letters.
function surfaceOf(letters) {
  const columns = new Map();
  const column = (x) => Math.floor(x / 8);
  for (const p of letters) {
    if (p.moving) continue;
    for (let c = column(p.sx - p.half); c <= column(p.sx + p.half); c++) {
      columns.set(c, Math.max(columns.get(c) ?? 0, p.h + p.cap));
    }
  }
  return (at, half) => {
    const x = Math.max(-view.width / 2, Math.min(view.width / 2, at));
    let top = 0;
    for (let c = column(x - half); c <= column(x + half); c++) {
      top = Math.max(top, columns.get(c) ?? 0);
    }
    return top;
  };
}

// The height a share of each mound's letters stand below, far to near.
const heights = (bank, share = 0.5) => bank.place().map(({ letters }) => {
  const hs = letters.map((p) => p.h).sort((a, b) => a - b);
  return hs[Math.floor(hs.length * share)] ?? 0;
});

test("accumulation is on by default, and reads URL strings", () => {
  assert.equal(createConfig().values.accumulation, true);
  assert.equal(createConfig({ accumulation: "true" }).values.accumulation, true);
  assert.equal(createConfig({ accumulation: "false" }).values.accumulation, false);
  const off = createConfig({ accumulation: false });
  off.set({ accumulation: "constructor" });
  assert.equal(off.values.accumulation, false);
});

test("nothing settles while it is off", () => {
  const sky = snow({ accumulation: false });
  sky.run(60);
  assert.equal(sky.bank.count(), 0);
});

test("a bank builds while the snow keeps coming", () => {
  const sky = snow();
  sky.run(300);
  assert.ok(sky.bank.count() > 100);
  assert.ok(sky.flurry.letters.length > 100);
});

test("melting keeps the heaviest snow on screen and bounded in number", () => {
  const sky = snow({ count: 1200, intensity: 5, fallSpeed: 3, minSize: 48 });
  sky.run(240);
  const typical = heights(sky.bank), tall = heights(sky.bank, 0.9);
  assert.ok(Math.max(...typical) < view.height * 0.4, `${typical}`);
  assert.ok(Math.max(...tall) < view.height * 0.85, `${tall}`);
  assert.ok(sky.bank.count() < 2500, `${sky.bank.count()}`);
});

test("turning it off clears the bank", () => {
  const sky = snow();
  sky.run(60);
  sky.config.set({ accumulation: false });
  sky.run(3);
  assert.equal(sky.bank.count(), 0);
});

test("the bank melts away once the snow stops", () => {
  const sky = snow();
  sky.run(60);
  sky.config.set({ intensity: 0 });
  sky.run(900);
  assert.equal(sky.bank.count(), 0, `${sky.bank.count()}`);
});

test("the pile holds near its melting height while eddies keep the snow coming", () => {
  for (const size of [view, { width: 390, height: 750 }]) {
    reseed();
    const config = { current: "eddies" };
    const sky = snow(config, size, createWind(createConfig(config)));
    sky.run(40);
    const middle = [0, 0, 0];                      // each mound's typical surface height
    for (let i = 0; i < 40; i++) {
      sky.run(2);
      sky.bank.place().forEach(({ letters }, layer) => {
        const columns = new Map();
        for (const p of letters.filter((q) => !q.moving && q.vh === 0)) {
          for (let c = Math.floor((p.sx - p.half) / 8); c * 8 <= p.sx + p.half; c++) {
            columns.set(c, Math.max(columns.get(c) ?? 0, p.h + p.cap));
          }
        }
        const tops = [...columns.values()].sort((a, b) => a - b);
        middle[layer] += (tops[Math.floor(tops.length / 2)] ?? 0) / 40;
      });
    }
    const ceilings = [0.3, 0.23, 0.16].map((share) => share * Math.min(size.width, size.height));
    middle.forEach((h, i) => assert.ok(h < ceilings[i] * 1.15, `${[size.width, i, h]}`));
  }
});

test("no drift towers over a phone while eddies keep the snow coming", () => {
  const phone = { width: 390, height: 750 };
  const config = { current: "eddies" };
  const sky = snow(config, phone, createWind(createConfig(config)));
  sky.run(40);
  let highest = 0;
  for (let i = 0; i < 40; i++) {
    sky.run(2);
    highest += Math.max(...all(sky.bank).map((p) => p.h)) / 40;
  }
  assert.ok(highest < phone.height * 0.3, `${highest}`);
});

test("a long snowfall stands the far mound above the near one", () => {
  const sky = snow();
  sky.run(400);
  const [far, middle, near] = heights(sky.bank);
  assert.ok(far > near && middle > 0 && near > 0, `${[far, middle, near]}`);
});

test("a letter settles exactly where it touches", () => {
  const sky = snow();
  let landings = 0;
  const land = sky.bank.catch;
  sky.bank.catch = (p, from) => {
    const s = 3.2 / p.d, x = p.x * s, h = view.height / 2 - p.y * s;
    if (!land(p, from)) return false;
    assert.ok(Math.abs(p.sx - x) < 1e-9 && Math.abs(p.h - h) < 1e-9);
    landings++;
    return true;
  };
  sky.run(120);
  assert.ok(landings > 100);
});

test("a depth change keeps each resting letter in its own mound", () => {
  const sky = snow();
  sky.run(60);
  for (const depth of [2, 1, 3.2]) {
    sky.config.set({ depth });
    sky.bank.refit();
    if (depth === 1) continue;
    sky.bank.place().reverse().forEach(({ letters }, near) => {
      for (const p of letters) {
        const third = ((p.d - 1) / (depth - 1)) * 3;
        assert.ok(third > near - 1e-9 && third < near + 1 + 1e-9, `${[depth, near, p.d]}`);
      }
    });
  }
});

test("resting letters take on a new size or depth", () => {
  const sky = snow();
  sky.run(60);
  for (const change of [{ minSize: 48 }, { depth: 5 }]) {
    sky.config.set(change);
    sky.bank.refit();
    const { minSize, depth } = sky.config.values;
    for (const p of all(sky.bank)) assert.ok(Math.abs(p.size - (minSize * depth) / p.d) < 1e-9);
  }
});

test("a frame that takes no time changes nothing", () => {
  const falling = (emptyFrame) => {
    reseed();
    const sky = snow();
    sky.run(20);
    if (emptyFrame) sky.flurry.step(0);
    sky.run(20);
    return sky.flurry.letters.map((p) => [p.x, p.y]);
  };
  assert.deepEqual(falling(true), falling(false));
});

test("no letter falls through to the bottom edge", () => {
  const sky = snow({ count: 1200, fallSpeed: 3, direction: 1, wind: 3 });
  sky.run(90, () => {
    for (const p of sky.flurry.letters) {
      const s = 3.2 / p.d;
      const below = view.height / 2 + p.y * s + 6 * s - view.height;
      if (Math.abs(p.x * s) <= view.width / 2) assert.ok(below < 6, `${below}`);
    }
  });
});

test("turning a phone finds snow and mounds across the new width", () => {
  const phone = { width: 390, height: 844 };
  const sky = snow({}, phone);
  sky.run(120);
  Object.assign(phone, { width: 844, height: 390 });
  const xs = all(sky.bank).map((p) => p.sx);
  assert.ok(Math.min(...xs) < -350 && Math.max(...xs) > 350);
  const falling = sky.flurry.letters.map((p) => p.x * (3.2 / p.d));
  assert.ok(Math.min(...falling) < -350 && Math.max(...falling) > 350);
});

test("support: no resting letter hangs unsupported", () => {
  const sky = snow();
  sky.run(120);
  sky.config.set({ intensity: 0, count: 0 });
  sky.run(10);
  for (const { letters } of sky.bank.place()) {
    for (const p of letters) {
      if (p.moving || p.vh > 0) continue;          // on its way down
      const below = surfaceOf(letters.filter((q) => q !== p && q.h < p.h));
      const gap = p.h - p.foot - below(p.sx, p.half);
      assert.ok(gap < p.size * 0.25, `${[gap, p.size]}`);
    }
  }
});

test("slope: letters only roll down, without jumps, and come to rest", () => {
  const sky = snow();
  const last = new Map();
  let rolls = 0;
  sky.run(120, () => {
    for (const p of all(sky.bank)) {
      const was = last.get(p);
      if (was) {
        assert.ok(p.h <= was.h, "rose");
        assert.ok(Math.hypot(p.sx - was.sx, p.h - was.h) < 600 * DT, "jumped");
      }
      assert.ok(Math.abs(p.sx) <= view.width / 2, "left the field");
      if (p.moving && !was?.moving) rolls++;
      last.set(p, { sx: p.sx, h: p.h, moving: p.moving });
    }
  });
  assert.ok(rolls > 50, `${rolls}`);
});

test("slope: once the snow stops the pile settles, with nothing left too steep", () => {
  for (const stickiness of [0, 0.5, 1]) {
    const sky = snow({ stickiness });
    sky.run(90);
    sky.config.set({ intensity: 0, count: 0 });
    sky.run(90);
    const letters = all(sky.bank);                 // melting can still set off the odd roll
    assert.ok(letters.filter((p) => p.moving).length <= letters.length * 0.01);
    const repose = 0.2 + 1.2 * stickiness;
    for (const { letters } of sky.bank.place()) {
      const level = surfaceOf(letters);
      for (const p of letters) {
        if (p.moving || p.vh > 0) continue;
        for (const way of [-1, 1]) {
          const slope = (p.h - p.foot - level(p.sx + way * p.size, p.half)) / p.size;
          assert.ok(slope <= repose + 0.1, `${[stickiness, slope]}`);
        }
      }
    }
  }
});

test("slope: stickier snow rolls less", () => {
  const rolls = (stickiness) => {
    reseed();
    const sky = snow({ stickiness });
    const moving = new Set();
    let started = 0;
    sky.run(60, () => {
      for (const p of all(sky.bank)) {
        if (p.moving && !moving.has(p)) { started++; moving.add(p); }
        if (!p.moving) moving.delete(p);
      }
    });
    return started;
  };
  const loose = rolls(0), sticky = rolls(1);
  assert.ok(loose > sticky * 1.3, `${[loose, sticky]}`);
});

test("wind: calm air lifts nothing and a gale lifts exposed letters", () => {
  const sky = snow();
  sky.run(90);
  assert.equal(sky.lifts(), 0);
  const gale = { sample: (x, y, z, out) => Object.assign(out, { x: 400, y: 0, z: 0, swirl: 0 }) };
  const before = sky.bank.count();
  const carried = sky.bank.step(DT, gale);
  assert.ok(carried.length > 20 && carried.length < before, `${[carried.length, before]}`);
  assert.ok(carried.every((p) => p.vy < 0 && p.vx > 0));
  assert.ok(sky.bank.count() <= before - carried.length);       // some melt away too
});

test("letters lifted off a mound never make others fade from the sky", () => {
  const config = { current: "squall" };
  const sky = snow(config, view, createWind(createConfig(config)));
  sky.run(120, () => assert.ok(sky.flurry.letters.every((p) => !p.dying)));
  assert.ok(sky.lifts() > 0);
});
