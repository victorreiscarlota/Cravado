import type { MetadataRoute } from "next";
import { GAMES } from "@/lib/games";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE.url, changeFrequency: "daily", priority: 1 },
    ...GAMES.map((g) => ({ url: `${SITE.url}/${g.slug}`, changeFrequency: "daily" as const, priority: 0.9 })),
    { url: `${SITE.url}/ranking`, changeFrequency: "daily", priority: 0.5 },
    { url: `${SITE.url}/catedras`, changeFrequency: "daily", priority: 0.5 },
    { url: `${SITE.url}/sobre`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE.url}/privacidade`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
