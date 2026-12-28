// Which sky the sun calls for, from the clock and a rough location.

const RAD = Math.PI / 180;

// The sun's height in degrees, using the low-precision almanac formulas.
export function sunElevation(date, latitude, longitude) {
  const d = date.getTime() / 86400000 - 10957.5;              // days since noon, 1 Jan 2000
  const g = (357.529 + 0.98560028 * d) * RAD;
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const tilt = (23.439 - 0.00000036 * d) * RAD;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(L), Math.cos(L));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(L));
  const siderealDegrees = (18.697374558 + 24.06570982441908 * d) * 15 + longitude;
  const hour = siderealDegrees * RAD - ascension;
  const lat = latitude * RAD;
  return Math.asin(Math.sin(lat) * Math.sin(declination) +
    Math.cos(lat) * Math.cos(declination) * Math.cos(hour)) / RAD;
}

// Longitude from the time zone; a mid-latitude guess, whose hemisphere daylight saving shows.
export function roughLocation(date) {
  const january = new Date(date.getFullYear(), 0, 1).getTimezoneOffset();
  const july = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
  return {
    latitude: july > january ? -35 : 40,
    longitude: -Math.max(january, july) / 4,
  };
}

// The phases of twilight, each six degrees of the sun's height below the horizon.
export function skyAt(height) {
  if (height >= 0) return "day";
  if (height >= -6) return "civil";
  if (height >= -12) return "twilight";      // nautical, the middle phase
  return height >= -18 ? "astronomical" : "night";
}

export function skyByTime(date = new Date()) {
  const { latitude, longitude } = roughLocation(date);
  return skyAt(sunElevation(date, latitude, longitude));
}
