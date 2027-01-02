import { reseed } from "./seed.js";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createConfig } from "../src/config.js";
import { ICONS } from "../src/fonts.js";
import { createWorld } from "../src/world.js";

const view = { width: 1400, height: 800 };
const still = {
  mean: 0,
  sample: (x, y, z, out) => Object.assign(out, { x: 0, y: 0, z: 0, swirl: 0 }),
};

beforeEach(reseed);

// A sky of falling letters that has been snowing for ten seconds.
function sky() {
  const config = createConfig({ accumulation: false });
  const { flurry, step } = createWorld(config, view, still);
  const run = (seconds) => {
    for (let i = 0; i < seconds * 30; i++) step(1 / 30);
  };
  run(10);
  return { config, letters: flurry.letters, run };
}

test("lowering the most letters aloft fades the surplus out", () => {
  const { config, letters, run } = sky();
  assert.ok(letters.length > 100, `${letters.length}`);
  config.set({ count: 50 });
  run(2);
  assert.ok(letters.length <= 50, `${letters.length}`);
});

test("a depth change keeps falling letters where they are on screen", () => {
  const { config, letters } = sky();
  const onScreen = () => letters.map((p) => [p.x, p.y].map((v) => (v * config.values.depth) / p.d));
  const before = onScreen();
  config.set({ depth: 2 });
  onScreen().flat().forEach((v, i) => assert.ok(Math.abs(v - before.flat()[i]) < 1e-9));
  assert.ok(letters.every((p) => p.d >= 1 && p.d <= 2));
});

test("a new letter mix changes the letters already aloft", () => {
  const { config, letters } = sky();
  config.set({ mix: { z: 1 }, capitals: 0 });
  assert.deepEqual([...new Set(letters.map((p) => p.glyph))], ["z"]);
});

test("a strong updraft doesn't hold letters along the top edge", () => {
  const updraft = {
    mean: 0,
    sample: (x, y, z, out) => Object.assign(out, { x: 0, y: -200, z: 0, swirl: 0 }),
  };
  const config = createConfig({ accumulation: false });
  const { flurry, step } = createWorld(config, view, updraft);
  for (let i = 0; i < 60 * 30; i++) step(1 / 30);
  const onScreen = (p) => (p.y * config.values.depth) / p.d + view.height / 2;
  const atEdge = flurry.letters.filter((p) => Math.abs(onScreen(p)) < 20).length;
  assert.ok(flurry.letters.length > 100, `${flurry.letters.length}`);
  assert.ok(atEdge < flurry.letters.length * 0.05, `${atEdge} of ${flurry.letters.length}`);
});

test("a restart begins the snowfall again, from the top of an empty sky", () => {
  const config = createConfig();
  const { bank, flurry, step, restart } = createWorld(config, view, still);
  const run = (seconds) => {
    for (let i = 0; i < seconds * 30; i++) step(1 / 30);
  };
  run(40);
  assert.ok(flurry.letters.length > 100 && bank.count() > 100);
  restart();
  assert.equal(flurry.letters.length + bank.count(), 0);
  run(3);
  // The first letters are arriving at an ordinary pace, all still in the upper half.
  assert.ok(flurry.letters.length > 0 && flurry.letters.length < 100, `${flurry.letters.length}`);
  assert.ok(flurry.letters.every((p) => p.y < 0));
});

// A snowfall in `names`, long enough for letters to settle.
function snowIn(names, settings) {
  const world = createWorld(createConfig(settings), view, still);
  world.setFaces(names);
  for (let i = 0; i < 40 * 30; i++) world.step(1 / 30);
  assert.ok(world.bank.count() > 100);
  return world;
}
const everyLetter = ({ flurry, bank }) => [...flurry.letters, ...bank.letters()];

test("a mix gives every face a fair share of the letters", () => {
  const faces = ["Baskerville", "Castoro", "Rounded"];
  const letters = everyLetter(snowIn(faces));
  for (const face of faces) {
    const share = letters.filter((p) => p.face === face).length / letters.length;
    assert.ok(share > 0.25 && share < 0.42, `${face} ${share}`);
  }
  for (const p of letters) assert.equal(ICONS.includes(p.glyph), p.face === "Rounded", p.glyph);
});

test("a font change reaches settled letters, keeping their characters", () => {
  const world = snowIn(["Baskerville"]);
  const before = everyLetter(world).map((p) => p.glyph);
  world.setFaces(["Jost"]);
  assert.ok(everyLetter(world).every((p) => p.face === "Jost"));
  assert.deepEqual(everyLetter(world).map((p) => p.glyph), before);
  world.setFaces(["Sharp"]);
  assert.ok(everyLetter(world).every((p) => ICONS.includes(p.glyph)));
  world.setFaces(["Castoro"]);
  assert.ok(everyLetter(world).every((p) => /^[a-z]$/i.test(p.glyph)));
});

test("setting the same faces again leaves each letter in its face", () => {
  const world = snowIn(["Baskerville", "Jost"]);
  const before = everyLetter(world).map((p) => p.face);
  world.setFaces(["Baskerville", "Jost"]);
  assert.deepEqual(everyLetter(world).map((p) => p.face), before);
});

test("capitals and the letter mix leave icons alone", () => {
  const config = createConfig({ accumulation: false });
  const world = createWorld(config, view, still);
  world.setFaces(["Rounded"]);
  for (let i = 0; i < 10 * 30; i++) world.step(1 / 30);
  config.set({ capitals: 1, mix: "vowels" });
  assert.ok(world.flurry.letters.every((p) => ICONS.includes(p.glyph)));
});
