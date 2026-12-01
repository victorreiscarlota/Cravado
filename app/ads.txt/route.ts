import { ADS } from "@/lib/config";

// AdSense requires /ads.txt to list your publisher id. Generated from NEXT_PUBLIC_ADSENSE_CLIENT.
export function GET() {
  const publisher = ADS.client.replace(/^ca-/, "");
  const body = publisher
    ? `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`
    : "# Defina NEXT_PUBLIC_ADSENSE_CLIENT para gerar este arquivo.\n";
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
