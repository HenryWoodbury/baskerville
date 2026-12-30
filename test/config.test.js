import assert from "node:assert/strict";
import { test } from "node:test";
import { createConfig } from "../src/config.js";

const buttons = ({ values }) => [values.showControls, values.showPause];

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
