import assert from "node:assert/strict";
import { test } from "node:test";
import { THEMES } from "../src/config.js";
import { FONTS } from "../src/fonts.js";
import { atlasSizeFor, legibleAlpha } from "../src/render.js";

// WCAG relative luminance and contrast, worked out apart from the renderer's own.
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (color) => color
  .map((v) => v / 255)
  .map((s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("every letter color stands out 3:1 against its whole sky", () => {
  for (const [name, { sky, letters }] of Object.entries(THEMES)) {
    for (const ink of letters) {
      for (const stop of sky) {
        assert.ok(contrast(rgb(ink), rgb(stop)) >= 3, `${name}: ${ink} on ${stop}`);
      }
    }
  }
});

test("the sky darkens with each phase from day to night", () => {
  const brightness = ["day", "civil", "twilight", "astronomical", "night"].map((name) =>
    THEMES[name].sky.reduce((sum, stop) => sum + luminance(rgb(stop)), 0));
  assert.deepEqual(brightness, brightness.toSorted((a, b) => b - a));
});

test("snow is light everywhere but soot", () => {
  for (const [name, { letters }] of Object.entries(THEMES)) {
    for (const ink of letters) assert.equal(luminance(rgb(ink)) > 0.8, name !== "soot", name);
  }
});

test("the farthest letters never fade below 3:1 against their sky", () => {
  for (const [name, { sky, letters }] of Object.entries(THEMES)) {
    for (const ink of letters) {
      const alpha = legibleAlpha(sky, ink);
      assert.ok(alpha < 1, `${name}: no room to fade`);
      for (const stop of sky) {
        const faded = rgb(ink).map((v, i) => v * alpha + rgb(stop)[i] * (1 - alpha));
        assert.ok(contrast(faded, rgb(stop)) >= 3, `${name}: ${ink} on ${stop} at ${alpha}`);
      }
    }
  }
});

test("letter sprites stay within memory however many faces are mixed", () => {
  // Three mips of each glyph, in boxes 1.6 times their size, at four bytes a pixel.
  const bytes = (size, glyphs) =>
    [1, 2, 4].reduce((sum, k) => sum + glyphs * ((size * 1.6) / k) ** 2 * 4, 0);
  const all = Object.keys(FONTS);                // nine text faces and two icon faces
  for (const wanted of [150, 480]) {
    assert.ok(bytes(atlasSizeFor(wanted, all, 1), 9 * 52 + 2 * 35) <= 200e6);
  }
  assert.equal(atlasSizeFor(153.6, ["Baskerville"], 1), 192);       // one font is not held back
  assert.equal(atlasSizeFor(480, ["Baskerville"], 1), 512);
});
