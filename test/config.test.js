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

const choice = ({ values }) => [values.family, ...facesInUse(values)];

test("each family stands for one typeface, picked apart from the family", () => {
  const config = createConfig();
  assert.deepEqual(choice(config), ["Serif", "Baskerville"]);
  config.set({ family: "Sans" });
  assert.deepEqual(choice(config), ["Sans", "Jost"]);
  config.set({ serifFont: "Castoro" });            // another family's typeface waits its turn
  assert.deepEqual(choice(config), ["Sans", "Jost"]);
  config.set({ family: "Serif" });
  assert.deepEqual(choice(config), ["Serif", "Castoro"]);
  config.set({ family: "Material Icons" });
  assert.deepEqual(choice(config), ["Material Icons", "Rounded"]);
  config.set({ family: "Mix" });                   // an empty Custom takes no share
  assert.deepEqual(choice(config), ["Mix", "Castoro", "Jost", "Roboto Mono", "Rounded"]);
  config.set({ customFonts: "Lobster" });
  assert.deepEqual(facesInUse(config.values).at(-1), "Lobster");
});

test("unknown typefaces and unusable lists are ignored", (t) => {
  t.mock.method(console, "warn", () => {});
  const config = createConfig();
  config.set({ serifFont: "Jost", sansFont: "Comic", customFont: "Lobster", customFonts: 3 });
  assert.deepEqual(config.get(), createConfig().get());
});

test("a refused setting is warned about once, and handing back settings never", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const config = createConfig();
  config.set(config.get());                      // a drive() function may return them all
  assert.equal(warn.mock.callCount(), 0);
  for (let i = 0; i < 3; i++) config.set({ family: "Custom", customFont: "Lobster" });
  assert.equal(warn.mock.callCount(), 2);
});

test("the Custom family needs a font, and falls back when emptied", (t) => {
  t.mock.method(console, "warn", () => {});
  const config = createConfig();
  config.set({ family: "Custom" });
  assert.deepEqual(choice(config), ["Serif", "Baskerville"]);
  // Built-in fonts are refused under either of their names.
  config.set({ customFonts: ["Lobster", "Lobster", "Jost", "Baskervville", "bad<name>"] });
  assert.deepEqual(config.values.customFonts, ["Lobster"]);
  config.set({ family: "Custom" });
  assert.deepEqual(choice(config), ["Custom", "Lobster"]);
  config.set({ customFonts: [] });
  assert.deepEqual(choice(config), ["Serif", "Baskerville"]);
});

test("Custom's typeface stays among the custom fonts", () => {
  // A URL may name the typeface before the list.
  const url = { family: "Custom", customFont: "Pacifico", customFonts: "Lobster,Pacifico" };
  const config = createConfig(url);
  assert.deepEqual(choice(config), ["Custom", "Pacifico"]);
  config.set({ customFonts: ["Caveat", "Pacifico"] });       // the one in use stays
  assert.deepEqual(choice(config), ["Custom", "Pacifico"]);
  config.set({ customFonts: ["Caveat"] });
  assert.deepEqual(choice(config), ["Custom", "Caveat"]);
});
