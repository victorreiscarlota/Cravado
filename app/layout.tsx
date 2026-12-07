import type { Metadata, Viewport } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/next";
import { ptBR } from "@clerk/localizations";
import { CloudSync } from "@/components/Account";
import { AchievementWatcher } from "@/components/AchievementNotifier";
import { Footer, Header } from "@/components/Header";
import { Preloader } from "@/components/Preloader";
import { RankingSync } from "@/components/RankingSync";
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
      <RankingSync />
      <AchievementWatcher />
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
        {/* AdSense, exactly as Google gives it: in <head> of every page, async so it never
            holds the page up. Its presence here is also how AdSense verifies the site. */}
        {ADS.client && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS.client}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body>
        <Preloader />
        {/* With cache components, ClerkProvider goes inside <body>. */}
        {AUTH_ENABLED ? (
          <ClerkProvider localization={ptBR} appearance={clerkAppearance}>
            {page}
          </ClerkProvider>
        ) : (
          page
        )}
        <Analytics />
      </body>
    </html>
  );
}
