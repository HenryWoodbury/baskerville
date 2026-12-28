// Dresses the credits page: the night sky, and each name set in its own face.

import { THEMES } from "./config.js";
import { cssFont, registerFonts } from "./fonts.js";

registerFonts();

const { sky, ink } = THEMES.night;
document.documentElement.style.setProperty("--ink", ink);
document.body.style.background = `linear-gradient(${sky.join(", ")}) fixed`;

for (const heading of document.querySelectorAll("[data-font]")) {
  heading.style.font = cssFont(heading.dataset.font, 30);
}
