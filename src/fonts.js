// The letter faces and families: presets from one table, custom ones from Google Fonts.

const face = (family, file, extra) => ({ family, file, ...extra });
const icons = (style) => face(`Material Symbols ${style}`,
  `material-symbols-${style.toLowerCase()}`, { icons: true });

export const FONTS = {
  "Baskerville":        face("Baskervville", "baskervville"),
  "Castoro":            face("Castoro", "castoro"),
  "Bodoni Moda":        face("Bodoni Moda", "bodoni-moda"),
  "Jost":               face("Jost", "jost"),
  "Noto Sans":          face("Noto Sans", "noto-sans"),
  "Radio Canada Big":   face("Radio Canada Big", "radio-canada-big"),
  "Roboto Mono":        face("Roboto Mono", "roboto-mono"),
  "JetBrains Mono":     face("JetBrains Mono", "jetbrains-mono"),
  "IBM Plex Mono":      face("IBM Plex Mono", "ibm-plex-mono"),
  "Rounded":            icons("Rounded"),
  "Sharp":              icons("Sharp"),
};

export const FAMILIES = {
  Serif: ["Baskerville", "Castoro", "Bodoni Moda"],
  Sans: ["Jost", "Noto Sans", "Radio Canada Big"],
  System: ["Roboto Mono", "JetBrains Mono", "IBM Plex Mono"],
  "Material Icons": ["Rounded", "Sharp"],
};

// The setting that holds each family's typeface.
export const PICKS = {
  Serif: "serifFont", Sans: "sansFont", System: "systemFont", "Material Icons": "iconFont",
  Custom: "customFont",
};

export const DEFAULT_FONT = "Baskerville";
export const FONT_NAME = /^[A-Za-z0-9]+( [A-Za-z0-9]+)*$/;

// The icons in the font files, by code point: weather, sky, travel and small things.
export const ICONS = String.fromCodePoint(
  0xeb3b, 0xefd8, 0xf1cd, 0xf159, 0xea0b, 0xe3aa, 0xe7e9, 0xf15c, 0xefef, 0xe51c, 0xead5, 0xea35,
  0xe87a, 0xe87e, 0xe3e3, 0xf0c6, 0xe539, 0xea99, 0xe50a, 0xe73c, 0xe518, 0xe90f, 0xe545, 0xe159,
  0xe405, 0xf174, 0xea63, 0xe91d, 0xe502, 0xef7a, 0xeb4c, 0xf09a, 0xf1ad, 0xe798, 0xe1c6,
).split("");

export const isIcon = (name) => FONTS[name]?.icons === true;

// Whether `name` is a built-in font, by its name here or at Google Fonts.
export const isBuiltIn = (name) =>
  Object.entries(FONTS).some(([own, { family }]) => name === own || name === family);

// The family named by a Google Fonts specimen link, or null.
export function fontFromLink(text) {
  const link = text.trim();
  let url, name;
  try {
    url = new URL(/^https?:/i.test(link) ? link : `https://${link}`);
    const found = url.pathname.match(/^\/(?:noto\/)?specimen\/([^/]+)/);    // any tab
    if (url.hostname !== "fonts.google.com" || !found) return null;
    name = decodeURIComponent(found[1].replace(/\+/g, " "));
  } catch {
    return null;
  }
  return FONT_NAME.test(name) ? name : null;
}

const SUBSETS = {
  "latin": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, " +
    "U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215",
  "latin-ext": "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, " +
    "U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113",
};

function register(family, file, descriptors) {
  const url = new URL(`../fonts/${file}.woff2`, import.meta.url);
  document.fonts.add(new FontFace(family, `url("${url}")`, descriptors));
}

// Called once at startup; importing this module stays safe outside a browser.
export function registerFonts() {
  for (const { family, file, icons: isIconFont } of Object.values(FONTS)) {
    if (isIconFont) register(family, `${file}-icons`);
    else {
      for (const subset in SUBSETS) {
        register(family, `${file}-${subset}`, { unicodeRange: SUBSETS[subset] });
      }
    }
  }
  // Bold text in the boxes.
  const bold = { weight: "700", unicodeRange: SUBSETS.latin };
  register(FONTS[DEFAULT_FONT].family, "baskervville-bold-latin", bold);
}

// A custom font goes by its Google Fonts family name.
const isPreset = (name) => Object.hasOwn(FONTS, name);
const familyOf = (name) => isPreset(name) ? FONTS[name].family : name;

// The chosen face, else the default, else any serif.
export const fontStack = (name) => `"${familyOf(name)}", "${FONTS[DEFAULT_FONT].family}", serif`;
export const cssFont = (name, size) => `${size}px ${fontStack(name)}`;

const stylesheets = new Map();   // custom font name -> the promise of its stylesheet

// Adds a custom font's stylesheet; the browser fetches the font itself once text needs it.
export function linkGoogle(name) {
  if (!stylesheets.has(name)) {
    stylesheets.set(name, new Promise((resolve, reject) => {
      // Every weight is asked for, so a font without a regular one still answers.
      const query = `${name.replaceAll(" ", "+")}:wght@100;200;300;400;500;600;700;800;900`;
      const link = Object.assign(document.createElement("link"), {
        rel: "stylesheet",
        href: `https://fonts.googleapis.com/css2?family=${query}&display=swap`,
        onload: resolve,
        onerror: () => {
          link.remove();
          stylesheets.delete(name);          // a later try asks again
          reject(new Error(`Google Fonts has no stylesheet for ${name}.`));
        },
      });
      document.head.append(link);
    }));
  }
  return stylesheets.get(name);
}

const PATIENCE = 5000;           // ms to wait on Google before doing without a font

function within(promise, name) {
  const late = new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`The ${name} font took too long to load.`)), PATIENCE);
  });
  return Promise.race([promise, late]);
}

async function fetchFont(name) {
  if (!isPreset(name)) await linkGoogle(name);
  // A preset loads both its subsets; a custom face has to cover plain Latin letters.
  const sample = isIcon(name) ? ICONS.join("") : isPreset(name) ? "aĀ" : "a";
  const faces = await document.fonts.load(`48px "${familyOf(name)}"`, sample);
  if (!faces.length) throw new Error(`The ${name} font did not load.`);
}

// Loads what the app draws, since canvas silently substitutes for a face that isn't ready.
export const loadFont = (name) => isPreset(name) ? fetchFont(name) : within(fetchFont(name), name);
