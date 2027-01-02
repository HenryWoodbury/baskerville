import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { FAMILIES, fontFromLink, FONTS } from "../src/fonts.js";

test("a Google Fonts page link names its family", () => {
  const named = {
    "https://fonts.google.com/specimen/Lobster": "Lobster",
    " fonts.google.com/specimen/Open+Sans?query=open ": "Open Sans",
    "https://fonts.google.com/noto/specimen/Noto+Serif+JP/": "Noto Serif JP",
    "https://fonts.google.com/specimen/Lobster/about": "Lobster",
    "https://fonts.google.com/noto/specimen/Noto+Sans+JP/glyphs": "Noto Sans JP",
  };
  for (const [link, name] of Object.entries(named)) assert.equal(fontFromLink(link), name, link);
});

test("other links and odd names are refused", () => {
  for (const link of [
    "", "Lobster", "https://example.com/specimen/Lobster", "https://fonts.google.com/icons",
    "https://fonts.google.com.example.com/specimen/Lobster",
    "https://fonts.google.com/specimen/%22%3E", "https://fonts.google.com/specimen/%E0",
    "javascript:alert(1)",
  ]) assert.equal(fontFromLink(link), null, link);
});

test("every preset belongs to one family and ships with its license", () => {
  assert.deepEqual(Object.values(FAMILIES).flat(), Object.keys(FONTS));
  for (const { file, icons } of Object.values(FONTS)) {
    const parts = icons ? ["icons"] : ["latin", "latin-ext"];
    const license = icons ? "LICENSE-material-symbols.txt" : `OFL-${file}.txt`;
    for (const name of [...parts.map((part) => `${file}-${part}.woff2`), license]) {
      const url = new URL(`../fonts/${name}`, import.meta.url);
      assert.ok(existsSync(url), url.pathname);
    }
  }
});
