import assert from "node:assert/strict";
import { test } from "node:test";
import { createConfig } from "../src/config.js";

const buttons = ({ values }) => [values.showControls, values.showPause];

test("the buttons or the shortcuts always stay on", () => {
  const open = ({ values }) => [values.showControls, values.shortcuts, values.showPause];
  const config = createConfig();
  config.set({ showControls: false });
  config.set({ shortcuts: false });                     // the buttons come back
  assert.deepEqual(open(config), [true, false, true]);
  config.set({ showControls: false });                  // the shortcuts come back
  assert.deepEqual(open(config), [false, true, false]);
  const both = createConfig({ showControls: "false", shortcuts: "false" });
  assert.deepEqual(open(both), [true, false, true]);
});

test("the play/pause button follows the switch for all the control buttons", () => {
  const config = createConfig();
  config.set({ showControls: false });
  assert.deepEqual(buttons(config), [false, false]);
  config.set({ showControls: true });
  assert.deepEqual(buttons(config), [true, true]);
  config.set({ showPause: false });
  assert.deepEqual(buttons(config), [true, false]);
  config.set({ showControls: true });                   // no switch, so nothing follows
  assert.deepEqual(buttons(config), [true, false]);
  assert.deepEqual(buttons(createConfig({ showControls: "false" })), [false, false]);
  const named = createConfig({ showControls: "false", showPause: "true" });
  assert.deepEqual(buttons(named), [false, true]);
});
