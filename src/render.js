// Draws the sky and the letters, far to near, with atmospheric perspective.

import { resolveTheme, THEMES } from "./config.js";
import { cssFont, DEFAULT_FONT } from "./fonts.js";

const MIN_CONTRAST = 3;          // WCAG threshold for large text (24px and up)
const MIPS = 3;
const ATLAS_STEP = 64;           // sprite sizes round up to this, so sliders rarely rebuild them
const FACE_BIAS = 0.35;          // below 1, a turning letter lingers face-on and snaps past edge-on

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminance(color) {
  const [r, g, b] = color.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const faced = (cos) => Math.sign(cos) * Math.pow(Math.abs(cos), FACE_BIAS);

// Lowest opacity at which ink stays legible against every part of the sky.
export function legibleAlpha(sky, ink) {
  const fg = rgb(ink);
  for (let alpha = 0.2; alpha < 1; alpha += 0.01) {
    const readable = sky.every((stop) => {
      const bg = rgb(stop);
      const mixed = fg.map((c, i) => c * alpha + bg[i] * (1 - alpha));
      return contrast(mixed, bg) >= MIN_CONTRAST;
    });
    if (readable) return alpha;
  }
  return 1;
}

export function createRenderer(canvas, config, view) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const atlas = new Map();       // shade and glyph -> mip levels, largest first
  let dpr = 1, background, atlasSize = 0;
  let atlasKey = "";
  let inks = [];                 // letter colors of the sky being drawn
  let floors = [];               // lowest legible opacity for each ink
  let face = DEFAULT_FONT;       // the font being drawn; changes only once loaded
  let optical = 1;               // size boost for faces with a small x-height

  function xHeight(name) {
    ctx.font = cssFont(name, 100);
    return ctx.measureText("x").actualBoundingBoxAscent;
  }

  function invalidate() {
    const { minSize, depth } = config.values;
    const theme = resolveTheme(config.values.theme);
    const { sky, letters } = THEMES[theme];
    inks = letters;
    floors = inks.map((ink) => legibleAlpha(sky, ink));
    // No face may look smaller than the default does at the same setting.
    optical = Math.max(1, xHeight(DEFAULT_FONT) / xHeight(face));
    atlasSize = Math.ceil((minSize * depth * dpr * optical) / ATLAS_STEP) * ATLAS_STEP;
    const key = `${face} ${theme} ${atlasSize}`;
    if (key !== atlasKey) {
      atlas.clear();
      atlasKey = key;
    }
    background = ctx.createLinearGradient(0, 0, 0, view.height);
    THEMES[theme].sky.forEach((c, i, all) => background.addColorStop(i / (all.length - 1), c));
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    // A touch screen can turn, and browser bars leave the view shorter than the screen.
    view.longSide = matchMedia("(pointer: coarse)").matches ? Math.max(screen.width, screen.height) : 0;
    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
    invalidate();
  }

  function sprite(glyph, shade) {
    const id = shade + glyph;
    let mips = atlas.get(id);
    if (mips) return mips;
    mips = [];
    for (let level = 0; level < MIPS; level++) {
      const size = atlasSize / 2 ** level;
      const box = Math.ceil(size * 1.6);
      const c = document.createElement("canvas");
      c.width = c.height = box;
      const g = c.getContext("2d");
      g.font = cssFont(face, size);
      g.fillStyle = inks[shade];
      // Center the inked shape, so each letter turns about its own middle.
      const m = g.measureText(glyph);
      g.fillText(
        glyph,
        box / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
        box / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
      );
      mips.push({ image: c, size });
    }
    atlas.set(id, mips);
    return mips;
  }

  function drawLetter(p) {
    const { minSize, depth, farAlpha } = config.values;
    const scale = depth / p.d;                       // 1 at the far plane
    const size = minSize * scale * dpr * optical;
    const x = (view.width / 2 + p.x * scale) * dpr;
    const y = (view.height / 2 + p.y * scale) * dpr;
    const nearness = depth > 1 ? (depth - p.d) / (depth - 1) : 1;

    // Orientation: roll in the page, then pitch and yaw, projected flat.
    const c = Math.cos(p.roll), s = Math.sin(p.roll);
    const cp = faced(Math.cos(p.pitch)), cy = faced(Math.cos(p.yaw));
    const sp = Math.sign(Math.sin(p.pitch)) * Math.sqrt(1 - cp * cp);
    const sy = Math.sign(Math.sin(p.yaw)) * Math.sqrt(1 - cy * cy);

    const shade = Math.floor(p.tone * inks.length);
    const far = Math.max(farAlpha, floors[shade]);
    const mips = sprite(p.glyph, shade);
    let level = 0;
    while (level < MIPS - 1 && size < mips[level + 1].size) level++;
    const { image } = mips[level];
    const k = size / mips[level].size;

    ctx.globalAlpha = (far + (1 - far) * Math.pow(nearness, 0.8)) * p.fade;
    ctx.setTransform(
      (c * cy + s * sp * sy) * k, s * cp * k,
      (-s * cy + c * sp * sy) * k, c * cp * k,
      x, y,
    );
    ctx.drawImage(image, -image.width / 2, -image.height / 2);
  }

  // Far to near, with each mound drawn among the falling letters at its own distance.
  function draw(falling, mounds) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, view.width, view.height);

    falling.sort((a, b) => b.d - a.d);
    let next = 0;
    for (const mound of mounds) {
      while (next < falling.length && falling[next].d >= mound.behind) drawLetter(falling[next++]);
      mound.letters.forEach(drawLetter);
    }
    while (next < falling.length) drawLetter(falling[next++]);
  }

  function setFont(name) {
    face = name;
    invalidate();
  }

  return { resize, invalidate, setFont, draw };
}
