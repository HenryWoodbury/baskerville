// The Help and Credits boxes, which open over the Mood panel, and hiding the controls.
// The browser's popovers close the boxes on Esc or a click elsewhere.

import { cssFont } from "./fonts.js";

export function setupSheets() {
  for (const sheet of document.querySelectorAll(".sheet")) sheet.append(boxFooter(sheet.id));
  for (const heading of document.querySelectorAll("[data-font]")) {
    heading.style.font = cssFont(heading.dataset.font, 18);
  }
}

let putAway = [];                // the boxes that were open when the controls were hidden

export const controlsHidden = () => document.body.matches(".bare, .tucked");

// "bare" hides every control, "tucked" all but the eye; returns whether `mode` is now on.
// Hidden boxes are closed, so a click on the snow can't dismiss what you can't see.
export function toggleControls(mode) {
  const was = controlsHidden();
  const on = document.body.classList.toggle(mode);
  if (!was) {
    putAway = [...document.querySelectorAll("[popover]:popover-open")].map((box) => box.id);
    for (const id of putAway.toReversed()) document.getElementById(id).hidePopover();
  } else if (!controlsHidden()) {
    for (const id of putAway) {
      if (id === "panel") document.getElementById(id).showPopover();
      else openSheet(id);
    }
  }
  return on;
}

// Works the Mood button, unless `H` or the eye has hidden it; focus follows into the panel.
export function toggleMood() {
  // With the buttons switched off, `H` has nothing to hide, so M opens Mood regardless.
  if (document.getElementById("controls").hidden) document.body.classList.remove("bare");
  else if (controlsHidden()) return;
  document.getElementById("panel-toggle").click();
  const panel = document.getElementById("panel");
  if (panel.matches(":popover-open")) panel.focus();
}

// The eye button hides the other controls and slides into their place.
export function setupEye(eye) {
  const bar = eye.parentElement;
  new ResizeObserver(() => {
    if (bar.offsetWidth) bar.style.setProperty("--travel", `${bar.offsetWidth - eye.offsetWidth}px`);
  }).observe(bar);
  blurAfterMouse(eye).addEventListener("click", () => {
    eye.setAttribute("aria-label", toggleControls("tucked") ? "Show controls" : "Hide controls");
  });
}

// Opening from the panel's own button keeps a box nested in the panel.
const openSheet = (id) => document.querySelector(`#panel [popovertarget="${id}"]`).click();

// After a mouse click, focus is let go, leaving Space free to pause.
export function blurAfterMouse(target, focused = target) {
  target.addEventListener("click", (e) => {
    if (e.detail) focused.blur();
  });
  return target;
}

// The footer of the panel and of each box. `current` names the box it sits in, if any.
export function boxFooter(current) {
  const footer = document.createElement("div");
  footer.className = "box-footer";
  const entry = (id, text) => {
    if (id !== current) return current ? swapButton(current, id, text) : openButton(id, text);
    const here = Object.assign(document.createElement("span"), { textContent: text });
    here.setAttribute("aria-current", "page");
    return here;
  };
  const copyright = `© ${new Date().getFullYear()} Henry Woodbury`;
  footer.append(entry("help", "Help"), " | ", entry("credits", "Credits"), ` | ${copyright}`);
  return footer;
}

const newButton = (text) => blurAfterMouse(
  Object.assign(document.createElement("button"), { type: "button", textContent: text }),
);

function openButton(id, text) {
  const button = newButton(text);
  button.setAttribute("popovertarget", id);
  return button;
}

// Trades one box for the other.
function swapButton(from, to, text) {
  const button = newButton(text);
  button.addEventListener("click", (e) => {
    document.getElementById(from).hidePopover();
    openSheet(to);
    if (!e.detail) document.querySelector(`#${to} .close`).focus();   // keyboard users follow
  });
  return button;
}
