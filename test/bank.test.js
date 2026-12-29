import assert from "node:assert/strict";
import { test } from "node:test";
import { createBank } from "../src/bank.js";
import { createConfig } from "../src/config.js";
import { createFlurry } from "../src/flurry.js";

const view = { width: 1400, height: 800 };
const still = {
  mean: 0,
  sample: (x, y, z, out) => Object.assign(out, { x: 0, y: 0, z: 0, swirl: 0 }),
};

function snow(settings) {
  const config = createConfig({ accumulation: true, ...settings });
  const bank = createBank(config, view);
  const flurry = createFlurry(config, still, view, bank);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 30) { flurry.step(1 / 30); bank.step(1 / 30); }
  };
  return { config, bank, flurry, run };
}

// Height of each mound's highest settled letter, far to near.
const peaks = (bank) => bank.place().map(({ letters }) => Math.max(
  0, ...letters.filter((p) => !p.soaking).map((p) => view.height / 2 - p.y * (3.2 / p.d))));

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

test("the heaviest snow stays under the ceiling and the count", () => {
  const sky = snow({ count: 1200, intensity: 5, fallSpeed: 3, minSize: 48 });
  sky.run(240);
  assert.ok(Math.max(...peaks(sky.bank)) <= view.height * 0.3, `${peaks(sky.bank)}`);
  assert.ok(sky.bank.count() < 1800, `${sky.bank.count()}`);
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
  sky.run(400);
  assert.equal(sky.bank.count(), 0);
});

test("a long snowfall stands the far mound above the near one", () => {
  const sky = snow();
  sky.run(400);
  const [far, middle, near] = peaks(sky.bank);
  assert.ok(far > near && middle > 0 && near > 0, `${[far, middle, near]}`);
});

test("a landing letter stays close to where it fell", () => {
  const sky = snow();
  const moves = [];
  const land = sky.bank.catch;
  sky.bank.catch = (p, from) => {
    const x = p.x * (3.2 / p.d), y = view.height / 2 + p.y * (3.2 / p.d), d = p.d;
    if (!land(p, from)) return false;
    const size = 24 * (3.2 / d);
    moves.push(Math.max(Math.abs(p.sx - x), Math.abs(view.height - y - p.h)) / size);
    return true;
  };
  sky.run(120);
  assert.ok(moves.length > 100 && Math.max(...moves) <= 1, `${Math.max(...moves)}`);
});

test("a depth change keeps resting letters within the new range", () => {
  const sky = snow();
  sky.run(60);
  sky.config.set({ depth: 2 });
  sky.bank.redepth();
  const all = sky.bank.place().flatMap(({ letters }) => letters);
  assert.ok(all.every((p) => p.d >= 1 && p.d <= 2));
});

test("no letter falls through to the bottom edge", () => {
  const sky = snow({ count: 1200, fallSpeed: 3, direction: 1, wind: 3 });
  for (let i = 0; i < 90; i++) {
    sky.run(1);
    for (const p of sky.flurry.letters) {
      const s = 3.2 / p.d;
      const below = view.height / 2 + p.y * s + 6 * s - view.height;
      if (Math.abs(p.x * s) <= view.width / 2) assert.ok(below < 0, `${below}`);
    }
  }
});

test("turning a phone finds snow and mounds across the new width", () => {
  const phone = { width: 390, height: 844 };
  const config = createConfig({ accumulation: true });
  const bank = createBank(config, phone);
  const flurry = createFlurry(config, still, phone, bank);
  for (let t = 0; t < 120; t += 1 / 30) { flurry.step(1 / 30); bank.step(1 / 30); }
  Object.assign(phone, { width: 844, height: 390 });
  const xs = bank.place().flatMap(({ letters }) => letters.map((p) => p.sx));
  assert.ok(Math.min(...xs) < -350 && Math.max(...xs) > 350);
  const falling = flurry.letters.map((p) => p.x * (3.2 / p.d));
  assert.ok(Math.min(...falling) < -350 && Math.max(...falling) > 350);
});
