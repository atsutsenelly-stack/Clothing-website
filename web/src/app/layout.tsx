import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { AuthProvider } from "@/context/auth";
import { StoreProvider } from "@/context/store";
import { site } from "@/lib/site";

import "./globals.css";

const display = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});
const sans = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "NellyShop — Fashion for Women, Men & Kids in Ghana", template: "%s | NellyShop" },
  description: site.description,
  applicationName: "NellyShop",
  openGraph: { siteName: "NellyShop", type: "website", locale: "en_GH" },
};

export const viewport: Viewport = {
  themeColor: "#1c1917",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-50 bg-ink px-4 py-2 text-ivory focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Skip to content
        </a>
        <AuthProvider>
          <StoreProvider>
          <div className="bg-ink py-2 text-center text-xs tracking-wide text-ivory">
            Secure checkout with Mobile Money &amp; cards · Prices in GH₵
          </div>
          <Header />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer />
          </StoreProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
