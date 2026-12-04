const one = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

const two = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmt1 = (n: number) => one.format(n);
export const fmt2 = (n: number) => two.format(n);
export const fmt0 = (n: number) => whole.format(n);

export const round1 = (n: number) => Math.round(n * 10) / 10;

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function sum(values: number[]): number {
  return round1(values.reduce((a, b) => a + b, 0));
}

/**
 * Points for a round: 10 for a perfect answer, 5 when the error equals `half`,
 * 8 at half that error, and a long gentle tail after. Close answers keep most of their points.
 *
 * `grace` is the margin a person can't tell apart from exact (or the screen can't measure
 * finer than): misses inside it score 10, and it comes off every bigger miss too.
 */
export function closeness(error: number, half: number, grace = 0): number {
  const miss = Math.max(0, Math.abs(error) - grace);
  return round1(10 / (1 + (miss / half) ** 2));
}

export type Tier = "great" | "good" | "meh" | "bad";

export function tier(roundScore: number): Tier {
  if (roundScore >= 8.5) return "great";
  if (roundScore >= 6) return "good";
  if (roundScore >= 3) return "meh";
  return "bad";
}

export function verdict(total: number): string {
  if (total >= 46) return "Cravado. Nem precisava ter jogado.";
  if (total >= 40) return "Quase cirúrgico";
  if (total >= 32) return "Mandou bem";
  if (total >= 24) return "Na média. Amanhã tem mais.";
  if (total >= 14) return "Passou longe, mas passou";
  return "Seus sentidos tiraram o dia de folga";
}

export function plural(n: number, singular: string, pluralForm: string) {
  return `${fmt0(n)} ${n === 1 ? singular : pluralForm}`;
}

/** "+12,5" / "−3,1" with a real minus sign. */
export function signed(n: number): string {
  const s = fmt1(Math.abs(n));
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}
