import { describe, expect, it } from "vitest";
import type { Redis } from "@upstash/redis";
import {
  CATEDRA_MAX_MEMBERS,
  catedraTintColor,
  cleanCatedraMotto,
  cleanCatedraName,
  cleanCatedraTag,
  isValidCatedraSlug,
  slugifyCatedra,
} from "@/lib/catedra-types";
import {
  createCatedra,
  declineCatedraInvite,
  getCatedra,
  getCatedraMembers,
  getPlayerCatedras,
  getUserCatedraSlug,
  inviteToCatedra,
  joinCatedra,
  kickFromCatedra,
  leaveCatedra,
  listIncomingCatedraInvites,
  listOpenCatedras,
  readCatedraBoard,
  readSubsetBoard,
  recordCatedraDaily,
  resolveInviteCode,
  stripInviteCode,
  transferCatedraOwner,
  updateCatedra,
} from "@/lib/catedras";
import { avgKey, dayKey } from "@/lib/ranking";
import { FakeRedis } from "../support/fakeRedis";

const asRedis = (fake: FakeRedis) => fake as unknown as Redis;

describe("catedra-types", () => {
  it("normalizes names, tags, mottos, slugs, and tint colors", () => {
    expect(cleanCatedraName("  Cátedra   de Tom  ")).toBe("Cátedra de Tom");
    expect(cleanCatedraTag("áç-12x")).toBe("AC12");
    expect(cleanCatedraMotto("  precisão   sempre  ")).toBe("precisão sempre");
    expect(slugifyCatedra("Cátedra de Tom")).toBe("catedra-de-tom");
    expect(isValidCatedraSlug("catedra-de-tom")).toBe(true);
    expect(isValidCatedraSlug("A")).toBe(false);
    expect(catedraTintColor("auto", "regua")).toBe("var(--accent)");
    expect(catedraTintColor("auto", "tom")).toBe("var(--tom)");
    expect(catedraTintColor("grafite", "tom")).toBe("var(--ink-2)");
    expect(catedraTintColor("angulo", "regua")).toBe("var(--angulo)");
  });
});

describe("catedras lifecycle", () => {
  it("creates, reads, lists open, updates, and rotates invite codes", async () => {
    const db = asRedis(new FakeRedis());

    const shortName = await createCatedra(db, "user_owner", { name: "ab", tag: "TOM" });
    expect(shortName).toEqual({ ok: false, error: "name-short" });

    const shortTag = await createCatedra(db, "user_owner", { name: "Cátedra de Tom", tag: "T" });
    expect(shortTag).toEqual({ ok: false, error: "tag-short" });

    const created = await createCatedra(db, "user_owner", {
      name: "Cátedra de Tom",
      tag: "tom",
      glyph: "tom",
      tint: "tom",
      banner: "tom",
      motto: "Ouvido absoluto.",
      open: true,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.catedra.slug).toBe("catedra-de-tom");
    expect(created.catedra.tag).toBe("TOM");
    expect(await getUserCatedraSlug(db, "user_owner")).toBe("catedra-de-tom");

    // Duplicate user or slug fails
    expect(await createCatedra(db, "user_owner", { name: "Outra", tag: "OTR" })).toEqual({
      ok: false,
      error: "already-in-catedra",
    });
    expect(await createCatedra(db, "user_other", { name: "Catedra de Tom", tag: "TOM2" })).toEqual({
      ok: false,
      error: "name-taken",
    });

    // Resolve invite code & strip invite code
    const resolved = await resolveInviteCode(db, created.catedra.inviteCode);
    expect(resolved?.slug).toBe("catedra-de-tom");
    expect("inviteCode" in (resolved ?? {})).toBe(false);
    expect("inviteCode" in stripInviteCode(created.catedra)).toBe(false);

    // List open & search
    expect((await listOpenCatedras(db)).map((c) => c.slug)).toEqual(["catedra-de-tom"]);
    expect((await listOpenCatedras(db, "tom")).map((c) => c.slug)).toEqual(["catedra-de-tom"]);
    expect(await listOpenCatedras(db, "xyz")).toEqual([]);

    // Update & rotate invite code
    expect(await updateCatedra(db, "catedra-de-tom", "user_other", { motto: "nope" })).toEqual({
      ok: false,
      error: "forbidden",
    });
    const oldCode = created.catedra.inviteCode;
    const updated = await updateCatedra(db, "catedra-de-tom", "user_owner", {
      motto: "Precisão de régua.",
      open: false,
      rotateInvite: true,
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.catedra.open).toBe(false);
    expect(await listOpenCatedras(db)).toEqual([]);
    if (updated.catedra.inviteCode !== oldCode) {
      expect(await resolveInviteCode(db, oldCode)).toBeNull();
    }
    expect((await resolveInviteCode(db, updated.catedra.inviteCode))?.slug).toBe("catedra-de-tom");
  });

  it("handles invites, joining closed groups, kick, transfer, succession, and dissolution", async () => {
    const db = asRedis(new FakeRedis());
    const created = await createCatedra(db, "user_1", { name: "Seminário", tag: "SEM", open: false });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const { slug, inviteCode } = created.catedra;

    // Closed Cátedra blocks direct join without invite or code
    expect(await joinCatedra(db, "user_2", slug)).toEqual({ ok: false, error: "invite-required" });

    // Join via invite code
    const j2 = await joinCatedra(db, "user_2", slug, { code: inviteCode });
    expect(j2.ok).toBe(true);

    // Direct invite + list + decline + re-invite + accept
    expect(await inviteToCatedra(db, slug, "user_2", "user_3")).toEqual({ ok: false, error: "forbidden" });
    expect(await inviteToCatedra(db, slug, "user_1", "user_3")).toEqual({ ok: true });
    const invites = await listIncomingCatedraInvites(db, "user_3");
    expect(invites.map((i) => i.slug)).toEqual([slug]);

    await declineCatedraInvite(db, "user_3", slug);
    expect(await listIncomingCatedraInvites(db, "user_3")).toEqual([]);

    await inviteToCatedra(db, slug, "user_1", "user_3");
    expect((await joinCatedra(db, "user_3", slug)).ok).toBe(true);

    // Batch lookup
    const badges = await getPlayerCatedras(db, ["user_1", "user_2", "user_4"]);
    expect(badges.user_1?.tag).toBe("SEM");
    expect(badges.user_2?.tag).toBe("SEM");
    expect(badges.user_4).toBeUndefined();

    // Kick & transfer
    expect(await kickFromCatedra(db, slug, "user_1", "user_3")).toEqual({ ok: true });
    expect(await getUserCatedraSlug(db, "user_3")).toBeNull();

    expect(await transferCatedraOwner(db, slug, "user_1", "user_2")).toEqual({ ok: true });
    expect((await getCatedra(db, slug))?.ownerId).toBe("user_2");

    // Owner leaves -> transfers back to remaining oldest member (user_1)
    expect(await leaveCatedra(db, "user_2", slug)).toEqual({ ok: true, dissolved: false });
    expect((await getCatedra(db, slug))?.ownerId).toBe("user_1");
    expect((await getCatedraMembers(db, slug)).map((m) => m.userId)).toEqual(["user_1"]);

    // Last member leaves -> dissolves Cátedra
    expect(await leaveCatedra(db, "user_1", slug)).toEqual({ ok: true, dissolved: true });
    expect(await getCatedra(db, slug)).toBeNull();
    expect(await resolveInviteCode(db, inviteCode)).toBeNull();
  });

  it("caps members at CATEDRA_MAX_MEMBERS", async () => {
    const fake = new FakeRedis();
    const db = asRedis(fake);
    const created = await createCatedra(db, "user_0", { name: "Lotada", tag: "LOT", open: true });
    if (!created.ok) throw new Error("expected created");
    for (let i = 1; i < CATEDRA_MAX_MEMBERS; i++) {
      await fake.zadd(`cat:members:${created.catedra.slug}`, { score: i, member: `user_${i}` });
    }
    expect(await joinCatedra(db, "user_overflow", created.catedra.slug)).toEqual({ ok: false, error: "full" });
  });
});

describe("catedras leaderboards & subset boards", () => {
  it("ranks Cátedras by Top-5 daily average once 3 members are active", async () => {
    const db = asRedis(new FakeRedis());
    const c1 = await createCatedra(db, "u1", { name: "Alpha", tag: "ALP", open: true });
    const c2 = await createCatedra(db, "v1", { name: "Beta", tag: "BET", open: true });
    if (!c1.ok || !c2.ok) throw new Error("expected created");

    for (const u of ["u2", "u3", "u4", "u5", "u6"]) await joinCatedra(db, u, c1.catedra.slug);
    for (const v of ["v2", "v3"]) await joinCatedra(db, v, c2.catedra.slug);

    // 2 active members in Alpha -> not ranked yet
    await recordCatedraDaily(db, "u1", "medida", "facil", "2026-12-08", 400);
    await recordCatedraDaily(db, "u2", "medida", "facil", "2026-12-08", 420);
    expect(await readCatedraBoard(db, "2026-12-08", "facil", "medida", 10)).toEqual([]);

    // 6 total members in Alpha: top 5 are [500, 480, 460, 420, 400] -> avg 452 (ignoring 100)
    await recordCatedraDaily(db, "u3", "medida", "facil", "2026-12-08", 460);
    await recordCatedraDaily(db, "u4", "medida", "facil", "2026-12-08", 480);
    await recordCatedraDaily(db, "u5", "medida", "facil", "2026-12-08", 500);
    await recordCatedraDaily(db, "u6", "medida", "facil", "2026-12-08", 100);

    // 3 members in Beta: [452, 452, 452] -> avg 452 (tie at rank 1!)
    await recordCatedraDaily(db, "v1", "medida", "facil", "2026-12-08", 452);
    await recordCatedraDaily(db, "v2", "medida", "facil", "2026-12-08", 452);
    await recordCatedraDaily(db, "v3", "medida", "facil", "2026-12-08", 452);

    const board = await readCatedraBoard(db, "2026-12-08", "facil", "medida", 10);
    expect(board).toHaveLength(2);
    expect(board.every((e) => e.score === 452 && e.rank === 1)).toBe(true);
    const alphaEntry = board.find((e) => e.catedra.slug === "alpha");
    expect(alphaEntry?.activeToday).toBe(6);
  });

  it("reads subset boards for day and avg with competition ranking and playedToday flags", async () => {
    const fake = new FakeRedis();
    const db = asRedis(fake);
    await fake.zadd(dayKey("2026-12-08", "facil", "all"), { score: 850, member: "u1" });
    await fake.zadd(dayKey("2026-12-08", "facil", "all"), { score: 850, member: "u2" });
    await fake.zadd(dayKey("2026-12-08", "facil", "all"), { score: 700, member: "u3" });
    await fake.zadd(avgKey("facil", "all"), { score: 420, member: "u3" });

    const dayRows = await readSubsetBoard(db, ["u1", "u2", "u3", "u4"], "day", "2026-12-08", "facil", "all");
    expect(dayRows).toEqual([
      { userId: "u1", score: 850, rank: 1, playedToday: true },
      { userId: "u2", score: 850, rank: 1, playedToday: true },
      { userId: "u3", score: 700, rank: 3, playedToday: true },
      { userId: "u4", score: null, rank: null, playedToday: false },
    ]);

    const avgRows = await readSubsetBoard(db, ["u1", "u3"], "avg", "2026-12-08", "facil", "all");
    expect(avgRows[0]).toEqual({ userId: "u3", score: 420, rank: 1, playedToday: true });
    expect(avgRows[1]).toEqual({ userId: "u1", score: null, rank: null, playedToday: true });
  });
});
