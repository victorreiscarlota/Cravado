// An in-memory stand-in for the few Upstash Redis commands Raro's answers use. Values are
// kept as JSON and read back parsed, as the real client does.

export class FakeRedis {
  strings = new Map<string, string>();
  zsets = new Map<string, Map<string, number>>();
  ttl = new Map<string, number>();
  /** Set to make every command fail, as a database outage would. */
  down = false;

  private check() {
    if (this.down) throw new Error("database down");
  }

  async get<T>(key: string): Promise<T | null> {
    this.check();
    const v = this.strings.get(key);
    return v === undefined ? null : (JSON.parse(v) as T);
  }

  async set(key: string, value: unknown, opts?: { nx?: boolean; ex?: number }): Promise<"OK" | null> {
    this.check();
    if (opts?.nx && this.strings.has(key)) return null;
    this.strings.set(key, JSON.stringify(value));
    if (opts?.ex) this.ttl.set(key, opts.ex);
    else this.ttl.delete(key);
    return "OK";
  }

  async del(key: string) {
    this.check();
    return Number(this.strings.delete(key)) + Number(this.zsets.delete(key));
  }

  async exists(...keys: string[]) {
    this.check();
    return keys.filter((k) => this.strings.has(k) || this.zsets.has(k)).length;
  }

  async expire(key: string, seconds: number) {
    this.check();
    this.ttl.set(key, seconds);
    return 1;
  }

  async zincrby(key: string, by: number, member: string) {
    this.check();
    const z = this.zsets.get(key) ?? new Map<string, number>();
    z.set(member, (z.get(member) ?? 0) + by);
    this.zsets.set(key, z);
    return z.get(member)!;
  }

  async zrange<T>(key: string, start: number, stop: number, opts?: { withScores?: boolean }): Promise<T> {
    this.check();
    const rows = [...(this.zsets.get(key) ?? new Map<string, number>())].sort((a, b) => a[1] - b[1]);
    const end = stop < 0 ? rows.length + stop + 1 : stop + 1;
    return rows.slice(start, end).flatMap(([m, s]) => (opts?.withScores ? [m, s] : [m])) as T;
  }
}
