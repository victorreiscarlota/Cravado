// Answers Raro didn't recognise, counted per question with no name attached, so the lists
// can grow where players actually look. Read them with `node scripts/raro-misses.mjs`.

/** Where one question's unrecognised answers are counted (a sorted set: answer → times typed). */
export const missKey = (category: string) => `raro:miss:${category}`;

/** How many different answers each question keeps: the most typed ones. */
export const MISS_KEEP = 1000;

/** The form an answer is counted under: lower case, single spaces, accents kept for reading. */
export const missText = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
