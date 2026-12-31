import { reseed } from "./seed.js";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createBank } from "../src/bank.js";
import { createConfig } from "../src/config.js";
import { createWorld } from "../src/world.js";

const view = { width: 1400, height: 800 };
const phone = { width: 390, height: 750 };
const LIMIT = 3000;              // more resting letters than any test should reach
const DT = 1 / Number(process.env.FPS ?? 30);
const still = {
  mean: 0,
  sample: (x, y, z, out) => Object.assign(out, { x: 0, y: 0, z: 0, swirl: 0 }),
};

beforeEach(reseed);

// A null wind means the real one, made from the same settings.
function snow(settings, size = view, wind = still) {
  const config = createConfig({ accumulation: true, ...settings });
  const { bank, flurry, step } = createWorld(config, size, wind ?? undefined);
  let lifts = 0;
  const run = (seconds, each) => {
    for (let t = 0; t < seconds - DT / 2; t += DT) {
      lifts += step(DT).length;
      assert.ok(bank.count() < LIMIT, "the pile grows without limit");
      each?.();
    }
  };
  return { config, bank, flurry, run, lifts: () => lifts };
}

const all = (bank) => bank.place().flatMap(({ letters }) => letters);

// The tops of a mound's 8 px columns, from the letters not rolling.
function columnsOf(letters) {
  const columns = new Map();
  const column = (x) => Math.floor(x / 8);
  for (const p of letters) {
    if (p.moving) continue;
    for (let c = column(p.sx - p.half); c <= column(p.sx + p.half); c++) {
      columns.set(c, Math.max(columns.get(c) ?? 0, p.h + p.cap));
    }
  }
  return columns;
}

// The surface of a mound as a height at a spot.
function surfaceOf(letters) {
  const columns = columnsOf(letters);
  const column = (x) => Math.floor(x / 8);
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

// A letter lying face-on at a spot in the far mound, where a world unit is a screen px.
const letter = (sx, h) => ({
  glyph: "a", x: sx, y: view.height / 2 - h, d: 3.2, vx: 0, vy: 0, heft: 1, drag: 0.5,
  roll: 0, pitch: 0, yaw: 0, tone: 0, fade: 1, guest: false,
});

// Letters caught on the floor and then moved to their spots, each given as [sx, h].
function pile(...spots) {
  const bank = createBank(createConfig({ stickiness: 1 }), view);
  const letters = spots.map(([sx, h]) => {
    const p = letter(sx, 6);
    assert.ok(bank.catch(p));
    return Object.assign(p, { h, wait: 0 });
  });
  return { bank, letters };
}

test("a falling letter holds nothing up", () => {
  const { bank, letters: [below, above] } = pile([0, 200], [0, 214.4]);   // one on the other
  bank.step(DT, still);
  assert.ok(below.vh > 0 && above.vh > 0, `${[below.vh, above.vh]}`);
});

test("higher ground upwind shelters a letter from the wind", () => {
  // A stack of three, with one low letter to each side of it.
  const { bank, letters } = pile([0, 6], [0, 20.4], [0, 34.8], [-24, 6], [24, 6]);
  const [, , top, upwind, lee] = letters;
  const east = { sample: (x, y, z, out) => Object.assign(out, { x: 400, y: 0, z: 0, swirl: 0 }) };
  const carried = bank.step(DT, east);
  assert.ok(carried.includes(top) && carried.includes(upwind) && !carried.includes(lee));
});

test("clearing the mounds leaves bare ground", () => {
  const { bank } = pile([0, 6], [0, 20.4]);
  bank.step(DT, still);                                      // the pile now holds things up
  bank.clear();
  assert.equal(bank.count(), 0);
  assert.equal(bank.catch(letter(0, 20.4)), false);          // nothing there to land on
  assert.ok(bank.catch(letter(0, 6)));
});

test("a lifted letter lands only on its way down", () => {
  const bank = createBank(createConfig(), view);
  const lifted = { ...letter(0, 6), guest: true };
  assert.equal(bank.catch(lifted, lifted.y + 1), false);     // it was lower, so it is rising
  assert.ok(bank.catch(lifted, lifted.y - 1));
});

test("nothing settles while it is off", () => {
  const sky = snow({ accumulation: false });
  sky.run(60);
  assert.equal(sky.bank.count(), 0);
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

test("under eddies the pile holds near its melting height, with no drift towering", () => {
  for (const size of [view, phone]) {
    reseed();
    const sky = snow({ current: "eddies" }, size, null);
    sky.run(40);
    const middle = [0, 0, 0];                      // each mound's typical surface height
    let highest = 0;
    for (let i = 0; i < 40; i++) {
      sky.run(2);
      sky.bank.place().forEach(({ letters }, layer) => {
        const tops = [...columnsOf(letters.filter((q) => q.vh === 0)).values()];
        tops.sort((a, b) => a - b);
        middle[layer] += (tops[Math.floor(tops.length / 2)] ?? 0) / 40;
      });
      highest += Math.max(...all(sky.bank).map((p) => p.h)) / 40;
    }
    const meltHeights = [0.3, 0.23, 0.16].map((share) => share * Math.min(size.width, size.height));
    middle.forEach((h, i) => assert.ok(h < meltHeights[i] * 1.15, `${[size.width, i, h]}`));
    if (size === phone) assert.ok(highest < size.height * 0.3, `${highest}`);
  }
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
  sky.run(30);
  assert.ok(landings > 20, `${landings}`);
});

test("a depth change keeps each resting letter in its own mound", () => {
  const sky = snow();
  sky.run(60);
  for (const depth of [2, 1, 3.2]) {
    sky.config.set({ depth });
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
  const turned = { width: 390, height: 844 };
  const sky = snow({}, turned);
  sky.run(120);
  Object.assign(turned, { width: 844, height: 390 });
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
  const sky = snow({ current: "squall" }, view, null);
  sky.run(120, () => assert.ok(sky.flurry.letters.every((p) => !p.dying)));
  assert.ok(sky.lifts() > 0);
});
