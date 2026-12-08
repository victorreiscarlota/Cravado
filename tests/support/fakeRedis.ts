// An in-memory stand-in for the few Upstash Redis commands Raro's answers use. Values are
// kept as JSON and read back parsed, as the real client does.

export class FakeRedis {
  strings = new Map<string, string>();
  sets = new Map<string, Set<string>>();
  hashes = new Map<string, Map<string, string>>();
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

  async mget<T extends unknown[]>(...keys: string[]): Promise<T> {
    this.check();
    return keys.map((k) => {
      const v = this.strings.get(k);
      return v === undefined ? null : JSON.parse(v);
    }) as T;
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
    return (
      Number(this.strings.delete(key)) +
      Number(this.sets.delete(key)) +
      Number(this.hashes.delete(key)) +
      Number(this.zsets.delete(key))
    );
  }

  async exists(...keys: string[]) {
    this.check();
    return keys.filter((k) => this.strings.has(k) || this.sets.has(k) || this.hashes.has(k) || this.zsets.has(k)).length;
  }

  async expire(key: string, seconds: number) {
    this.check();
    this.ttl.set(key, seconds);
    return 1;
  }

  async sadd(key: string, ...members: string[]) {
    this.check();
    const s = this.sets.get(key) ?? new Set<string>();
    let added = 0;
    for (const m of members) {
      if (!s.has(m)) {
        s.add(m);
        added++;
      }
    }
    this.sets.set(key, s);
    return added;
  }

  async srem(key: string, ...members: string[]) {
    this.check();
    const s = this.sets.get(key);
    if (!s) return 0;
    let removed = 0;
    for (const m of members) if (s.delete(m)) removed++;
    return removed;
  }

  async smembers(key: string) {
    this.check();
    return [...(this.sets.get(key) ?? [])];
  }

  async sismember(key: string, member: string) {
    this.check();
    return this.sets.get(key)?.has(member) ? 1 : 0;
  }

  async scard(key: string) {
    this.check();
    return this.sets.get(key)?.size ?? 0;
  }

  async hset(key: string, fields: Record<string, unknown>) {
    this.check();
    const h = this.hashes.get(key) ?? new Map<string, string>();
    let added = 0;
    for (const [k, v] of Object.entries(fields)) {
      if (!h.has(k)) added++;
      h.set(k, String(v));
    }
    this.hashes.set(key, h);
    return added;
  }

  async hdel(key: string, ...fields: string[]) {
    this.check();
    const h = this.hashes.get(key);
    if (!h) return 0;
    let removed = 0;
    for (const f of fields) if (h.delete(f)) removed++;
    return removed;
  }

  async hgetall<T>(key: string): Promise<T | null> {
    this.check();
    const h = this.hashes.get(key);
    if (!h || h.size === 0) return null;
    return Object.fromEntries(h.entries()) as T;
  }

  async hexists(key: string, field: string) {
    this.check();
    return this.hashes.get(key)?.has(field) ? 1 : 0;
  }

  async hlen(key: string) {
    this.check();
    return this.hashes.get(key)?.size ?? 0;
  }

  async zadd(key: string, entry: { score: number; member: string }) {
    this.check();
    const z = this.zsets.get(key) ?? new Map<string, number>();
    const existed = z.has(entry.member);
    z.set(entry.member, entry.score);
    this.zsets.set(key, z);
    return existed ? 0 : 1;
  }

  async zrem(key: string, ...members: string[]) {
    this.check();
    const z = this.zsets.get(key);
    if (!z) return 0;
    let removed = 0;
    for (const m of members) if (z.delete(m)) removed++;
    return removed;
  }

  async zcard(key: string) {
    this.check();
    return this.zsets.get(key)?.size ?? 0;
  }

  async zscore(key: string, member: string) {
    this.check();
    const v = this.zsets.get(key)?.get(member);
    return v === undefined ? null : v;
  }

  async zmscore(key: string, members: string[]) {
    this.check();
    const z = this.zsets.get(key);
    return members.map((m) => (z?.has(m) ? z.get(m)! : null));
  }

  async zincrby(key: string, by: number, member: string) {
    this.check();
    const z = this.zsets.get(key) ?? new Map<string, number>();
    z.set(member, (z.get(member) ?? 0) + by);
    this.zsets.set(key, z);
    return z.get(member)!;
  }

  async zrange<T>(key: string, start: number, stop: number, opts?: { rev?: boolean; withScores?: boolean }): Promise<T> {
    this.check();
    const rows = [...(this.zsets.get(key) ?? new Map<string, number>())].sort((a, b) =>
      opts?.rev ? b[1] - a[1] : a[1] - b[1],
    );
    const end = stop < 0 ? rows.length + stop + 1 : stop + 1;
    return rows.slice(start, end).flatMap(([m, s]) => (opts?.withScores ? [m, s] : [m])) as T;
  }
}
