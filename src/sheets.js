// The Help and Credits boxes, which open over the Mood panel.
// The browser's popovers close them on Esc or a click elsewhere.

import { cssFont } from "./fonts.js";

export function setupSheets() {
  for (const heading of document.querySelectorAll("[data-font]")) {
    heading.style.font = cssFont(heading.dataset.font, 18);
  }
}

let putAway = [];                // the boxes that were open when the controls were hidden

// Hidden boxes are closed, so a click on the snow can't dismiss what you can't see.
export function toggleControls() {
  if (document.body.classList.toggle("bare")) {
    putAway = [...document.querySelectorAll("[popover]:popover-open")].map((box) => box.id);
    for (const id of putAway.toReversed()) document.getElementById(id).hidePopover();
    return;
  }
  for (const id of putAway) {
    // Help and Credits reopen from their buttons, which keeps them nested in the panel.
    if (id === "panel") document.getElementById(id).showPopover();
    else document.querySelector(`#panel [popovertarget="${id}"]`).click();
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
