// One schema drives defaults, validation, URL parameters and the settings panel.

import { DEFAULT_FONT, FAMILIES, FONT_NAME, FONTS, LISTS } from "./fonts.js";
import { skyByTime } from "./sun.js";

// `sharp` turns gusts from a sway into bursts between lulls; `reach` scales eddy width.
export const CURRENTS = {
  calm:   { drift: 0.3, gust: 0.1, sharp: 0, turbulence: 14, vortices: 0, spin: 0,   reach: 1,   updraft: 0 },
  breeze: { drift: 1.8, gust: 0.1, sharp: 0, turbulence: 12, vortices: 0, spin: 0,   reach: 1,   updraft: 0 },
  eddies: { drift: 0.2, gust: 0.1, sharp: 0, turbulence: 18, vortices: 7, spin: 160, reach: 1.5, updraft: 8 },
  gusts:  { drift: 0.2, gust: 2.6, sharp: 1, turbulence: 22, vortices: 2, spin: 90,  reach: 1,   updraft: 4 },
  squall: { drift: 2.4, gust: 0.9, sharp: 0, turbulence: 70, vortices: 6, spin: 210, reach: 1,   updraft: 14 },
};

const VOWELS = { a: 8, e: 12, i: 7, o: 8, u: 3 };
const ENGLISH = {
  e: 12.7, t: 9.1, a: 8.2, o: 7.5, i: 7, n: 6.7, s: 6.3, h: 6.1, r: 6, d: 4.3, l: 4, c: 2.8,
  u: 2.8, m: 2.4, w: 2.4, f: 2.2, g: 2, y: 2, p: 1.9, b: 1.5, v: 1, k: 0.8, j: 0.15,
  x: 0.15, q: 0.1, z: 0.07,
};
const EVEN = Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].map((c) => [c, 1]));

// Add an entry here, or pass a { glyph: weight } object to set({ mix }).
export const MIXES = { english: ENGLISH, even: EVEN, vowels: VOWELS };

// `ink` colors the text; `letters` lists the inks the snow is drawn in.
export const THEMES = {
  night: { sky: ["#090d18", "#141c30", "#27324a"], ink: "#eef0f4", letters: ["#eef0f4"] },
  // A clear winter sky, deep enough for white letters.
  day: { sky: ["#3f6fa8", "#507cac", "#6189b5"], ink: "#ffffff", letters: ["#ffffff"] },
  soot: { sky: ["#ffffff", "#fbfbf9", "#f3f3f0"], ink: "#1d1914", letters: ["#1d1914"] },
  // Each twilight is darker than the last; civil and astronomical appear only by the clock.
  civil: { sky: ["#46638c", "#5f6c8e", "#93705f"], ink: "#ffffff", letters: ["#ffffff"] },
  twilight: { sky: ["#3a456b", "#594d74", "#7a5563"], ink: "#ffffff", letters: ["#ffffff"] },
  astronomical: { sky: ["#1c2344", "#333059", "#4f3d60"], ink: "#f1eef8", letters: ["#eef0f4"] },
};

// "system" follows the device's light or dark setting; "clock" follows the sun.
export const darkScheme = () => globalThis.matchMedia?.("(prefers-color-scheme: dark)");
export function resolveTheme(name) {
  if (name === "system") return darkScheme()?.matches === false ? "day" : "night";
  return name === "clock" ? skyByTime() : name;
}

const range = (group, label, def, min, max, step) =>
  ({ group, label, type: "range", default: def, min, max, step });
const toggle = (group, label, def) => ({ group, label, type: "toggle", default: def });
const choice = (group, label, def, options) =>
  ({ group, label, type: "choice", default: def, options });

export const SCHEMA = {
  count:     range("Snow", "Max. letters aloft", 300, 0, 1200, 10),
  intensity: range("Snow", "Density", 1, 0, 5, 0.1),
  fallSpeed: range("Snow", "Fall speed", 1, 0.2, 3, 0.05),
  tumble:    range("Snow", "Tumble", 0.45, 0, 1, 0.05),
  accumulation: toggle("Snow", "Accumulation", true),
  stickiness:   range("Snow", "Stickiness", 0.25, 0, 1, 0.05),

  current:   choice("Wind", "Current", "eddies", Object.keys(CURRENTS)),
  wind:      range("Wind", "Wind strength", 1, 0, 3, 0.05),
  direction: range("Wind", "Wind direction", 0.35, -1, 1, 0.05),
  eddySize:  range("Wind", "Eddy size", 1, 0.4, 2.5, 0.05),

  family:    choice("Letters", "Family", "Serif", [...Object.keys(LISTS), "Mix"]),
  // The choices for `font` depend on the family, so it has no fixed options.
  font:      choice("Letters", "Font", DEFAULT_FONT, null),
  ...Object.fromEntries(Object.entries(FAMILIES).map(([family, names]) =>
    [LISTS[family], { type: "fonts", default: names, options: names, panel: false }])),
  customFonts: { type: "fonts", default: [], panel: false },
  // `panel: false` settings are set by URL or code.
  mix:       { ...choice("Letters", "Letter mix", "english", Object.keys(MIXES)), panel: false },
  capitals:  { ...range("Letters", "Share of capitals", 0.12, 0, 1, 0.01), panel: false },
  minSize:   range("Letters", "Smallest letter (px)", 24, 24, 48, 1),
  depth:     range("Letters", "Depth (nearest ÷ farthest)", 3.2, 1, 5, 0.1),
  farAlpha:  range("Letters", "Farthest opacity", 0.45, 0.2, 1, 0.01),
  theme:     choice("Appearance", "Sky", "clock", ["night", "day", "twilight", "clock", "soot", "system"]),
};

function coerce(key, value) {
  const s = SCHEMA[key];
  if (s.type === "range") {
    const n = value === "" || value === null ? NaN : Number(value);
    return Number.isFinite(n) ? Math.min(s.max, Math.max(s.min, n)) : undefined;
  }
  if (s.type === "toggle") {
    const word = String(value);                  // URL values arrive as strings
    return word === "true" || word === "false" ? word === "true" : undefined;
  }
  if (key === "font") return typeof value === "string" && value ? value : undefined;
  if (s.type === "fonts") return fontList(s, value);
  if (key === "mix" && value && typeof value === "object") {
    const weights = Object.entries(value)
      .map(([glyph, weight]) => [glyph, Number(weight)])
      .filter(([glyph, weight]) => glyph && weight > 0 && Number.isFinite(weight));
    return weights.length ? Object.fromEntries(weights) : undefined;
  }
  return s.options.includes(value) ? value : undefined;
}

// Font names, as an array or a comma-separated string; only custom ones may be none.
function fontList({ options }, value) {
  if (!Array.isArray(value) && typeof value !== "string") return undefined;
  const names = (Array.isArray(value) ? value : value.split(",")).map((n) => String(n).trim());
  if (!options) {
    const custom = (n) => FONT_NAME.test(n) && n !== "Mix" && !Object.hasOwn(FONTS, n);
    return [...new Set(names.filter(custom))];
  }
  const chosen = options.filter((n) => names.includes(n));
  return chosen.length ? chosen : undefined;
}

// Makes `family` and `font` agree with each other and with the fonts in use.
function settleFonts(values, patch, before, ignore) {
  const named = (key) => Object.hasOwn(patch, key);
  const listed = (family) => values[LISTS[family]] ?? [];

  // A font named without a family brings its own, back in use if it was not.
  if (named("font") && values.font !== "Mix" && !listed(values.family).includes(values.font)) {
    const preset = Object.keys(FAMILIES).find((f) => FAMILIES[f].includes(values.font));
    const home = preset ?? (values.customFonts.includes(values.font) ? "Custom" : null);
    if (!home) {
      ignore("font", values.font);
      values.font = before.font;
    } else if (!named("family")) {
      values.family = home;
      if (preset) {
        values[LISTS[home]] = FAMILIES[home].filter((n) => n === values.font || listed(home).includes(n));
      }
    }
  }
  if (values.family === "Custom" && !values.customFonts.length) {
    if (named("family")) ignore("family", "Custom");
    values.family = named("family") && before.family !== "Custom" ? before.family : "Serif";
  }
  if (values.family === "Mix") values.font = "Mix";
  else {
    const leavingMix = before.family === "Mix" && !named("font");
    if (leavingMix || (values.font !== "Mix" && !listed(values.family).includes(values.font))) {
      values.font = listed(values.family)[0];
    }
  }
}

// The faces the letters are drawn in.
export function facesInUse(values) {
  if (values.family === "Mix") return Object.values(LISTS).flatMap((key) => values[key]);
  return values.font === "Mix" ? values[LISTS[values.family]] : [values.font];
}

// Custom letter mixes are objects, so equal contents must not count as a change.
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createConfig(overrides = {}) {
  const values = Object.fromEntries(Object.entries(SCHEMA).map(([k, s]) => [k, s.default]));
  const listeners = new Set();
  const warned = new Set();      // one warning per setting until it gets a good value

  const ignore = (key, raw) => {
    if (!warned.has(key)) console.warn(`baskerville: ignored setting ${key}=${raw}`);
    warned.add(key);
  };

  function set(patch) {
    const before = { ...values };
    for (const [key, raw] of Object.entries(patch)) {
      const value = Object.hasOwn(SCHEMA, key) ? coerce(key, raw) : undefined;
      if (value === undefined) {
        ignore(key, raw);
        continue;
      }
      warned.delete(key);
      values[key] = value;
    }
    settleFonts(values, patch, before, ignore);
    const changed = new Set(Object.keys(values).filter((k) => !same(values[k], before[k])));
    if (changed.size) listeners.forEach((fn) => fn(values, changed));
  }

  set(overrides);
  return {
    values,
    set,
    get: () => ({ ...values }),
    subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
  };
}
