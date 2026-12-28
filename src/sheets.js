// The Help and Credits boxes, which open over the Mood panel.
// The browser's popovers close them on Esc or a click elsewhere.

import { cssFont } from "./fonts.js";

export function setupSheets() {
  for (const heading of document.querySelectorAll("[data-font]")) {
    heading.style.font = cssFont(heading.dataset.font, 18);
  }
}

export function sheetButton(id, text) {
  const button = Object.assign(document.createElement("button"), {
    type: "button", textContent: text,
  });
  button.setAttribute("popovertarget", id);
  button.addEventListener("click", (e) => {
    if (e.detail) button.blur();   // after a mouse click, leave Space free to pause
  });
  return button;
}
