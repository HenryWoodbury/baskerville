import assert from "node:assert/strict";
import { test } from "node:test";
import { createConfig, facesInUse, SCHEMA } from "../src/config.js";

test("accumulation is on by default, and reads URL strings", (t) => {
  t.mock.method(console, "warn", () => {});
  assert.equal(createConfig().values.accumulation, true);
  assert.equal(createConfig({ accumulation: "true" }).values.accumulation, true);
  assert.equal(createConfig({ accumulation: "false" }).values.accumulation, false);
  const off = createConfig({ accumulation: false });
  off.set({ accumulation: "constructor" });
  assert.equal(off.values.accumulation, false);
});

test("numbers are held to their range, and unusable values are ignored", (t) => {
  t.mock.method(console, "warn", () => {});
  const config = createConfig();
  config.set({ count: 99999, wind: -5 });
  assert.deepEqual([config.values.count, config.values.wind], [SCHEMA.count.max, 0]);
  const before = config.get();
  config.set({ count: "many", depth: "", theme: "mauve", accumulation: 1, nonsense: 1 });
  assert.deepEqual(config.get(), before);
  config.set({ count: "450" });                  // URL values arrive as strings
  assert.equal(config.values.count, 450);
});

test("a custom letter mix keeps its usable weights", (t) => {
  t.mock.method(console, "warn", () => {});
  const config = createConfig();
  let changes = 0;
  config.subscribe(() => changes++);
  config.set({ mix: { a: 3, b: "1", c: 0, d: -1, e: "x", "": 2 } });
  assert.deepEqual(config.values.mix, { a: 3, b: 1 });
  config.set({ mix: { a: 3, b: 1 } });           // the same weights are not a change
  config.set({ mix: { z: 0 } });                 // nothing usable
  assert.deepEqual(config.values.mix, { a: 3, b: 1 });
  assert.equal(changes, 1);
});

const choice = ({ values }) => [values.family, values.font];

test("the font follows the family, and a named font brings its family", () => {
  const config = createConfig();
  assert.deepEqual(choice(config), ["Serif", "Baskerville"]);
  config.set({ family: "Sans" });
  assert.deepEqual(choice(config), ["Sans", "Jost"]);
  config.set({ font: "Castoro" });
  assert.deepEqual(choice(config), ["Serif", "Castoro"]);
  config.set({ font: "Mix" });
  assert.deepEqual(choice(config), ["Serif", "Mix"]);
  assert.deepEqual(facesInUse(config.values), ["Baskerville", "Castoro", "Cormorant Garamond"]);
  config.set({ family: "Mix" });
  assert.equal(facesInUse(config.values).length, 11);
  config.set({ family: "System" });                     // leaving Mix picks one font
  assert.deepEqual(choice(config), ["System", "Roboto Mono"]);
  assert.deepEqual(choice(createConfig({ font: "Jost" })), ["Sans", "Jost"]);
  assert.deepEqual(choice(createConfig({ font: "Mix", family: "Icons" })), ["Icons", "Mix"]);
});

test("a family keeps at least one font, and naming an unticked one ticks it", () => {
  const config = createConfig({ sansFonts: "Noto Sans,Nonsense", family: "Sans" });
  assert.deepEqual(config.values.sansFonts, ["Noto Sans"]);
  assert.deepEqual(choice(config), ["Sans", "Noto Sans"]);
  config.set({ font: "Jost" });
  assert.deepEqual(config.values.sansFonts, ["Jost", "Noto Sans"]);
  config.set({ sansFonts: ["Source Sans 3"] });         // the font in use is unticked
  assert.deepEqual(choice(config), ["Sans", "Source Sans 3"]);
});

test("unknown fonts and unusable lists are ignored", (t) => {
  t.mock.method(console, "warn", () => {});
  const config = createConfig();
  config.set({ font: "Comic", serifFonts: [], sansFonts: 3 });
  assert.deepEqual(config.get(), createConfig().get());
});

test("the Custom family needs a font, and falls back when emptied", (t) => {
  t.mock.method(console, "warn", () => {});
  const config = createConfig();
  config.set({ family: "Custom" });
  assert.deepEqual(choice(config), ["Serif", "Baskerville"]);
  config.set({ customFonts: ["Lobster", "Lobster", "Jost", "bad<name>", "Mix"] });
  assert.deepEqual(config.values.customFonts, ["Lobster"]);
  config.set({ family: "Custom" });
  assert.deepEqual(choice(config), ["Custom", "Lobster"]);
  config.set({ customFonts: [] });
  assert.deepEqual(choice(config), ["Serif", "Baskerville"]);
  const url = createConfig({ customFonts: "Lobster,Pacifico", font: "Pacifico" });
  assert.deepEqual(choice(url), ["Custom", "Pacifico"]);
});
