# UML Use Case Diagram — Actors & Functional Capabilities

Captures every actor interacting with Cravado and the system's core use cases, including `<<include>>` and `<<extend>>` relationships.

```mermaid
flowchart LR
  Guest(["Actor: Guest Player"])
  SignedIn(["Actor: Signed-In Player"])
  Maintainer(["Actor: Maintainer"])
  Crawler(["Actor: Search / Ad Crawler"])
  WikidataSys(["External System: Wikidata"])
  ClerkSys(["External System: Clerk"])

  subgraph CravadoBoundary["System Boundary: Cravado (ocravado.com.br)"]
    UC_PlayDaily(("UC-01: Play Daily Challenge\n(10 games, 5 rounds, 0..50)"))
    UC_PlayPractice(("UC-02: Play Practice Mode\n(unlimited runs)"))
    UC_Diff(("UC-03: Switch Difficulty\n(Fácil / Difícil)"))
    UC_Share(("UC-04: Share Daily Result\n(emoji grid / Web Share)"))
    UC_Prefs(("UC-05: Customize Theme & Sound\n(18 themes, mute toggle)"))
    UC_LocalStats(("UC-06: View Local Stats &\n13 Achievements (/perfil)"))
    UC_ViewRanking(("UC-07: Browse Leaderboards\n(/ranking — Today & All-Time)"))

    UC_RaroSuggest(("UC-08: Use Non-Spoiling\nRaro Suggestions"))
    UC_SeedTargets(("UC-09: Generate Deterministic\nDaily Targets"))
    UC_RecordBeacon(("UC-10: Record Anonymous\nDaily Player Beacon (HLL)"))

    UC_Auth(("UC-11: Sign In / Manage Account"))
    UC_CloudSync(("UC-12: Sync Stats Across Devices\n(60d rolling metadata)"))
    UC_EditProfile(("UC-13: Edit Profile\n(name, photo, bio, banner, glyph)"))
    UC_SubmitRank(("UC-14: Submit & Server-Verify\nDaily Score (/api/ranking/submit)"))
    UC_OptIn(("UC-15: Toggle 'Mostrar meu nome'\n(Opt-In Ranking Identity)"))

    UC_WarmPin(("UC-16: Pin Daily Raro Set &\nRefresh Wikidata via after()"))
    UC_TriageMiss(("UC-17: Triage Raro Misses &\nRefresh Fallback Snapshot"))
    UC_Release(("UC-18: Run CI & Release\n(develop -> master)"))
    UC_Crawl(("UC-19: Read SEO & Ads Metadata\n(sitemap, robots, OG, ads.txt)"))
  end

  SignedIn -.->|"generalization (inherits all guest UCs)"| Guest

  Guest --> UC_PlayDaily & UC_PlayPractice & UC_Diff & UC_Prefs & UC_LocalStats & UC_ViewRanking
  UC_PlayDaily -.->|"<<include>>"| UC_SeedTargets
  UC_PlayDaily -.->|"<<include>>"| UC_RecordBeacon
  UC_Share -.->|"<<extend>> (after round 5)"| UC_PlayDaily
  UC_RaroSuggest -.->|"<<extend>> (during Raro)"| UC_PlayDaily
  UC_RaroSuggest -.->|"<<extend>> (during Raro)"| UC_PlayPractice
  UC_PlayDaily -.->|"<<include>> (Raro only)"| UC_WarmPin

  SignedIn --> UC_Auth & UC_EditProfile & UC_OptIn
  UC_SubmitRank -.->|"<<extend>> (signed-in daily done)"| UC_PlayDaily
  UC_CloudSync -.->|"<<extend>> (signed-in stats changed)"| UC_PlayDaily
  UC_Auth --> ClerkSys
  UC_CloudSync --> ClerkSys
  UC_EditProfile --> ClerkSys
  UC_ViewRanking -.->|"opted-in profiles"| ClerkSys

  UC_WarmPin --> WikidataSys
  Maintainer --> UC_TriageMiss & UC_Release
  UC_TriageMiss --> WikidataSys
  Crawler --> UC_Crawl
```

## Use Case Summary

| Group | Use Cases | Access |
| --- | --- | --- |
| **Core Gameplay** | UC-01..UC-06, UC-08..UC-10 | Open to all visitors (`localStorage`, zero sign-up wall) |
| **Accounts & Competitive Ranking** | UC-07, UC-11..UC-15 | Browsing `/ranking` is public; submitting scores, syncing stats, editing profile, and toggling `"Mostrar meu nome"` require Clerk sign-in |
| **Operations & Crawlers** | UC-16..UC-19 | Automated via Next.js `after()`, GitHub Actions CI/Release Gate, CLI scripts (`raro-misses.mjs`, `raro-snapshot.mjs`), and static metadata routes |

Related: [C4 System Context](./01-c4-system-context.md) · [Activity Diagrams](./17-uml-activity-diagrams.md)
