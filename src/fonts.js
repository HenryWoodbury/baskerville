// The letter faces, registered from one table so adding a face takes one line.

export const FONTS = {
  "Baskerville":        { family: "Baskervville",       file: "baskervville",       weight: 400 },
  "Libre Baskerville":  { family: "Libre Baskerville",  file: "libre-baskerville",  weight: 400 },
  "Castoro":            { family: "Castoro",            file: "castoro",            weight: 400 },
  "Cormorant Garamond": { family: "Cormorant Garamond", file: "cormorant-garamond", weight: 500 },
};

export const DEFAULT_FONT = "Baskerville";

const SUBSETS = {
  "latin": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, " +
    "U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215",
  "latin-ext": "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, " +
    "U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113",
};

function register(family, file, weight, subset) {
  const url = new URL(`../fonts/${file}-${subset}.woff2`, import.meta.url);
  const unicodeRange = SUBSETS[subset];
  document.fonts.add(new FontFace(family, `url("${url}")`, { weight: String(weight), unicodeRange }));
}

// Called once at startup; importing this module stays safe outside a browser.
export function registerFonts() {
  for (const { family, file, weight } of Object.values(FONTS)) {
    for (const subset in SUBSETS) register(family, file, weight, subset);
  }
  // Bold text in the boxes.
  register(FONTS[DEFAULT_FONT].family, "baskervville-bold", 700, "latin");
}

const face = (name, size) => `${FONTS[name].weight} ${size}px "${FONTS[name].family}"`;

// What to draw with: the chosen face, else the default, else any serif.
export const cssFont = (name, size) =>
  `${face(name, size)}, "${FONTS[DEFAULT_FONT].family}", serif`;

// Loads both subsets, since canvas would silently substitute for a face that isn't ready.
export async function loadFont(name) {
  const faces = await document.fonts.load(face(name, 48), "aĀ");
  if (!faces.length) throw new Error(`The ${name} font did not load.`);
}
