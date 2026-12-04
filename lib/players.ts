// How many people played today, counted for real. Each browser gets a random id the first
// time it plays a round on a given day; the server adds it to that day's HyperLogLog, which
// keeps only an estimate of how many different ids it saw, never the ids themselves.

/** Where a day's players are counted. */
export const playersKey = (day: string) => `pl:day:${day}`;

/** Below this many players the home page shows no count: "3 pessoas" says the opposite of what it's for. */
export const PLAYERS_MIN = 10;

/** The shape of the random id each browser keeps. */
export const PLAYER_ID = /^[a-z0-9-]{16,64}$/i;

/** The busiest the simulated counter gets (around 21h in Brasília). */
export const SIMULATED_PEAK = 200;

/** Hours since midnight in Brasília (UTC−3, no daylight saving), with the minutes as a fraction. */
const brasiliaHours = (d: Date) => (((d.getUTCHours() - 3 + 24) % 24) + d.getUTCMinutes() / 60);

const bump = (h: number, at: number, width: number) =>
  // Measured round the clock, so 23h and 1h are two hours apart
  Math.exp(-((Math.min(Math.abs(h - at), 24 - Math.abs(h - at)) / width) ** 2) / 2);

/** How busy the day is at hour `h`: quiet before dawn, a lunch bump, a rise after school, the evening peak. */
const shape = (h: number) => 0.06 + 0.3 * bump(h, 12.5, 1.5) + 0.5 * bump(h, 17, 2.2) + bump(h, 21, 1.8);
const PEAK_SHAPE = Math.max(...Array.from({ length: 24 * 60 }, (_, m) => shape(m / 60)));

/**
 * FOR LOCAL DEVELOPMENT AND VERCEL PREVIEWS ONLY: a believable "playing now" number to see
 * the counter's look through the day. Never shown on the live site (see PlayersToday in HomeBoard). Peaks at
 * SIMULATED_PEAK in the evening, a dozen or so before dawn, with a small wobble that changes
 * each minute.
 */
export function simulatedPlaying(now: Date = new Date()): number {
  const h = brasiliaHours(now);
  const minute = Math.floor(now.getTime() / 60000);
  const wobble = Math.sin(minute * 12.9898) * 0.04;
  return Math.max(1, Math.min(SIMULATED_PEAK, Math.round(SIMULATED_PEAK * (shape(h) / PEAK_SHAPE) * (1 + wobble))));
}
