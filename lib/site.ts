// Server-side site settings (metadata, sitemap, robots).

function resolveUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export const SITE = {
  name: "Cravado",
  url: resolveUrl(),
  title: "Cravado — jogos diários de percepção",
  description:
    "Dez jogos rápidos para testar seus sentidos e seu repertório: tom, cor, ângulo, quantidade, ritmo, tempo, centro, medida, movimento e respostas raras. Um desafio novo todo dia, igual para todo mundo. Será que você crava?",
  contactEmail: "fvictoreiss03@gmail.com",
  /** The game's page on Twitter/X, where feedback goes. The footer link shows only when this is set. */
  feedbackUrl: "https://x.com/ocravadojogos",
};
