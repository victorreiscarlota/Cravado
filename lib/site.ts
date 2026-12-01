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
    "Seis jogos rápidos para testar seus sentidos: tom, cor, ângulo, quantidade, ritmo e tempo. Um desafio novo todo dia, igual para todo mundo. Será que você crava?",
  // TODO: troque pelo seu e-mail de contato público antes de publicar.
  contactEmail: "contato@seudominio.com.br",
};
