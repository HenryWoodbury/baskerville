import assert from "node:assert/strict";
import { test } from "node:test";
import { roughLocation, skyAt, sunElevation } from "../src/sun.js";

test("the sun's height picks the phase, six degrees to each twilight", () => {
  const phases = [10, -3, -9, -15, -30].map(skyAt);
  assert.deepEqual(phases, ["day", "civil", "twilight", "astronomical", "night"]);
});

test("the sun is high at local noon and below the horizon at midnight", () => {
  const at = (time, latitude, longitude) => sunElevation(new Date(time), latitude, longitude);
  // The March equinox at the equator, 90° east: nearly overhead, then nearly underfoot.
  assert.ok(at("2026-03-20T06:00Z", 0, 90) > 85);
  assert.ok(at("2026-03-20T18:00Z", 0, 90) < -85);
  // The June solstice at 40° north, 75° west.
  assert.ok(Math.abs(at("2026-06-21T17:00Z", 40, -75) - 73.4) < 0.5);
});

test("the time zone gives a rough location in the right hemisphere", (t) => {
  const zone = process.env.TZ;
  t.after(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });
  const locationIn = (name) => {
    process.env.TZ = name;
    return roughLocation(new Date("2026-06-01T12:00Z"));
  };
  assert.deepEqual(locationIn("America/New_York"), { latitude: 40, longitude: -75 });
  assert.deepEqual(locationIn("Australia/Sydney"), { latitude: -35, longitude: 150 });
});
