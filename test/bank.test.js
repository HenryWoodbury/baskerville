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

// Height of each mound's highest letter, far to near.
const peaks = (bank) => bank.place().map(({ letters }) =>
  Math.max(0, ...letters.map((p) => view.height / 2 - p.y * (3.2 / p.d))));

test("accumulation is off unless asked for, and reads URL strings", () => {
  assert.equal(createConfig().values.accumulation, false);
  assert.equal(createConfig({ accumulation: "true" }).values.accumulation, true);
  assert.equal(createConfig({ accumulation: "false" }).values.accumulation, false);
  assert.equal(createConfig({ accumulation: "constructor" }).values.accumulation, false);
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
