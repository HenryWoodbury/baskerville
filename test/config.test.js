import assert from "node:assert/strict";
import { test } from "node:test";
import { createConfig, SCHEMA } from "../src/config.js";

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
