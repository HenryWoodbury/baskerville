// Dresses the credits page: the chosen sky, and each name set in its own face.

import { SCHEMA } from "./config.js";
import { cssFont, registerFonts } from "./fonts.js";
import { applyTheme, onSkyChange, savedChoice } from "./theme.js";

registerFonts();

function dress() {
  const saved = savedChoice();
  const choice = SCHEMA.theme.options.includes(saved) ? saved : SCHEMA.theme.default;
  const { sky } = applyTheme(choice);
  document.body.style.background = `linear-gradient(${sky.join(", ")}) fixed`;
  document.querySelector("[data-home]").href = `./?theme=${choice}`;
}

dress();
onSkyChange(dress);

for (const heading of document.querySelectorAll("[data-font]")) {
  heading.style.font = cssFont(heading.dataset.font, 24);
}
