# Sequence Diagrams — Raro Answer Pipeline, Wikidata Pinning & Feedback Loops

Detailed runtime sequences for Raro's daily answer pinning, background Wikidata refresh via Next.js `after()`, non-spoiling autocomplete, and anonymous hit/miss feedback loops.

---

## 1. Daily Answer Set Pinning & Non-Blocking Background Wikidata Refresh

```mermaid
sequenceDiagram
  autonumber
  participant Client as games/raro.tsx (prefetch & loadSet)
  participant CDN as Vercel CDN (s-maxage=86400)
  participant Route as GET /api/raro/set
  participant Mem as Server Map Cache (days / versions)
  participant Redis as Upstash Redis
  participant WD as Wikidata SPARQL (query.wikidata.org)

  Client->>CDN: GET /api/raro/set?d=2026-12-07&c=dinossauro
  alt Vercel Edge Cache HIT
    CDN-->>Client: 200 RaroSetData (instant)
  else Edge Cache MISS
    CDN->>Route: Forward request
    Route->>Route: Validate isCategory(c) & d in {today, yesterday}
    Route->>Mem: Check days.get("2026-12-07/dinossauro")
    alt In-Memory HIT
      Mem-->>Route: RaroSetData
    else In-Memory MISS
      Route->>Redis: GET raro:pin:2026-12-07:dinossauro
      alt Pin does not exist yet (first request of day)
        Route->>Redis: currentVersion("dinossauro") -> raro:v:dinossauro
        Note over Route: If missing, seeds bundledVersion() into raro:set & raro:v
        Route->>Redis: ZRANGE raro:hit:dinossauro & raro:hit:dinossauro:2026-12-07
        Note over Route: earlierHits = allHits - todayHits (freezes day points)
        Route->>Redis: SET raro:pin:2026-12-07:dinossauro {v, hits} NX EX 259200
        Note over Route: NX ensures concurrent first requests converge on 1 pin
        Route->>Route: Register after(() => freshen(db, day, q, stale))
      end
      Route->>Redis: GET raro:set:dinossauro:{pin.v}
      Route->>Route: dayRows(version, pin.hits) -> blend prior & hits (1.0..10.0)
      Route->>Mem: Cache in days Map (cap 500)
      Route-->>CDN: 200 RaroSetData (max-age=600, s-maxage=86400)
      CDN-->>Client: 200 RaroSetData
    end
  end

  par Background after() execution (BUDGET_MS = 45s)
    opt Question is Wikidata-sourced & stale (>7d or not fetched, retry >1h)
      Route->>Redis: SET raro:lock:dinossauro 1 NX EX 300
      Route->>WD: POST SPARQL query (User-Agent: Cravado)
      WD-->>Route: JSON bindings (labels, aliases, sitelinks/pop)
      Route->>Route: cleanEntries() + guard (>=15 & >=50% prev size)
      Route->>Redis: SET raro:set:dinossauro:w{ts} & SET raro:v:dinossauro
      Route->>Redis: EXPIRE old version 3d + DEL raro:lock:dinossauro
    end
    Route->>Redis: SET raro:warm:2026-12-07 1 NX EX 3600
    opt Won daily warm-up lock
      loop Each stale Wikidata question in tomorrow's schedule (2026-12-08)
        Route->>WD: Pre-fetch & store fresh w{ts} version in Redis
      end
    end
  end
```

---

## 2. Client Matching, Non-Spoiling Suggestions & Anonymous Hit / Miss Telemetry

```mermaid
sequenceDiagram
  autonumber
  actor Player as Player
  participant RaroUI as games/raro.tsx (useDeferredValue)
  participant Engine as lib/rules/raro.ts (buildSet, suggest, findAnswer)
  participant HitAPI as POST /api/raro/hit
  participant MissAPI as POST /api/raro/miss
  participant Redis as Upstash Redis

  Player->>RaroUI: Types "tiran" (>= 2 letters)
  RaroUI->>Engine: suggest(set, "tiran", limit=6)
  Note over Engine: Ranks prefix -> word prefix -> substring -> typo<br/>Ties broken by canonical name, length, pt-BR alpha (NEVER rarity)
  Engine-->>RaroUI: Up to 6 Suggestion items (opens listbox, hides hint)

  Player->>RaroUI: Submits text
  RaroUI->>Engine: findAnswer(set, text)
  Note over Engine: 1. Exact squeezed spelling (strips articles/numbers/LEADS)<br/>2. Whole-word unambiguous match (non-legacy)<br/>3. Unique Damerau-Levenshtein typo (1 edit >=5, 2 edits >=9)

  alt Unrecognized answer (null)
    RaroUI->>RaroUI: Shake input, show miss note (round continues)
    RaroUI->>MissAPI: POST { category, text } (keepalive)
    MissAPI->>MissAPI: IP-hash RL 40/1m + confirm not in today's daySet
    MissAPI->>Redis: ZINCRBY raro:miss:{category} 1 normalizedText (2% trim top 1000)
  else Recognized answer (RaroMatch)
    RaroUI->>RaroUI: Animate Sounding ocean depth chart (0..11,000m) + chime()
    RaroUI->>HitAPI: POST { category, id } (keepalive)
    HitAPI->>HitAPI: IP-hash RL 40/1m + verify id exists in today's daySet
    HitAPI->>Redis: ZINCRBY raro:hit:{q} 1 id + ZINCRBY raro:hit:{q}:{day} 1 id (TTL 3d)
  end
```

Related: [State Machines](./10-state-machines.md) · [Data & ER Storage](./07-data-er-storage.md) · [ADR-0007](../decisions/0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md)
