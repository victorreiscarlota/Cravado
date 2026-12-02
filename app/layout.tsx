import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/next";
import { ptBR } from "@clerk/localizations";
import { CloudSync } from "@/components/Account";
import { Footer, Header } from "@/components/Header";
import { AUTH_ENABLED } from "@/lib/auth";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { ADS, DEFAULT_THEME, THEME_SCRIPT } from "@/lib/config";
import { SITE } from "@/lib/site";
import "./globals.css";

const sans = Archivo({
  variable: "--font-sans",
  subsets: ["latin"],
  axes: ["wdth"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: "%s · Cravado" },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: SITE.name,
    title: SITE.title,
    description: SITE.description,
  },
  twitter: { card: "summary_large_image" },
  // Lets AdSense verify the site during review.
  other: ADS.client ? { "google-adsense-account": ADS.client } : {},
};

export const viewport: Viewport = {
  themeColor: "#f4f0e8",
  // Lets the page run under the notch; the layout pads itself with safe-area insets.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const page = (
    <>
      <Header />
      <main className="site-main">{children}</main>
      <Footer />
      <CloudSync />
    </>
  );

  return (
    <html
      lang="pt-BR"
      data-theme={DEFAULT_THEME}
      className={`${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies the saved theme before first paint, so it never flashes the default. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {/* With cache components, ClerkProvider goes inside <body>. */}
        {AUTH_ENABLED ? (
          <ClerkProvider localization={ptBR} appearance={clerkAppearance}>
            {page}
          </ClerkProvider>
        ) : (
          page
        )}
        <Analytics />
        {ADS.client && (
          <Script
            id="adsbygoogle-init"
            async
            strategy="afterInteractive"
            crossOrigin="anonymous"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS.client}`}
          />
        )}
      </body>
    </html>
  );
}
