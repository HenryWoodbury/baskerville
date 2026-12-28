// The Help and Credits boxes, which open over the Mood panel.
// The browser's popovers close them on Esc or a click elsewhere.

import { cssFont } from "./fonts.js";

export function setupSheets() {
  for (const sheet of document.querySelectorAll(".sheet")) sheet.append(boxFooter(sheet.id));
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

// The footer of the panel and of each box. `current` names the box it sits in, if any.
export function boxFooter(current) {
  const footer = document.createElement("footer");
  footer.className = "box-footer";
  const entry = (id, text) => {
    if (id !== current) return current ? swapButton(current, id, text) : openButton(id, text);
    const here = Object.assign(document.createElement("span"), { textContent: text });
    here.setAttribute("aria-current", "page");
    return here;
  };
  footer.append(
    entry("help", "Help"), " | ", entry("credits", "Credits"), ` | © ${new Date().getFullYear()} Henry Woodbury`,
  );
  return footer;
}

const newButton = (text) =>
  Object.assign(document.createElement("button"), { type: "button", textContent: text });

function openButton(id, text) {
  const button = newButton(text);
  button.setAttribute("popovertarget", id);
  button.addEventListener("click", (e) => {
    if (e.detail) button.blur();   // after a mouse click, leave Space free to pause
  });
  return button;
}

// Trades one box for the other, opening it from the panel's button so it stays nested there.
function swapButton(from, to, text) {
  const button = newButton(text);
  button.addEventListener("click", (e) => {
    if (e.detail) button.blur();
    document.getElementById(from).hidePopover();
    document.querySelector(`#panel [popovertarget="${to}"]`).click();
    if (!e.detail) document.querySelector(`#${to} .close`).focus();   // keyboard users follow
  });
  return button;
}
