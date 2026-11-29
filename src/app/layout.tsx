import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { CinematicBackground } from "@/components/cinematic-background";
import { site } from "@/content/site";

const vazirmatn = localFont({
  src: "../fonts/Vazirmatn-var.woff2",
  variable: "--font-vazirmatn",
  weight: "100 900",
  display: "swap",
  fallback: ["Tahoma", "Arial", "sans-serif"],
});

const estedad = localFont({
  src: "../fonts/Estedad-var.woff2",
  variable: "--font-estedad",
  weight: "100 900",
  display: "swap",
  fallback: ["Tahoma", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "۵۰۰ مایل | برنامهٔ سفر آخر هفته از تهران به گیلان",
    template: "%s | ۵۰۰ مایل",
  },
  description: site.description,
  keywords: [
    "سفر به گیلان",
    "برنامه سفر",
    "سفر آخر هفته",
    "تهران به رشت",
    "جاذبه‌های گیلان",
    "هزینه سفر گیلان",
    "ماسوله",
    "لاهیجان",
  ],
  authors: [{ name: site.name }],
  creator: site.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    siteName: site.name,
    title: "۵۰۰ مایل | برنامهٔ سفر آخر هفته از تهران به گیلان",
    description: site.description,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "۵۰۰ مایل — برنامهٔ سفر آخر هفته از تهران به گیلان",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "۵۰۰ مایل | برنامهٔ سفر آخر هفته از تهران به گیلان",
    description: site.description,
    images: ["/og.png"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#050d12",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: site.name,
  alternateName: site.nameEn,
  url: site.url,
  inLanguage: "fa-IR",
  description: site.description,
  potentialAction: {
    "@type": "SearchAction",
    target: `${site.url}/destinations?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl" className={`${vazirmatn.variable} ${estedad.variable}`}>
      <body className="min-h-dvh antialiased">
        <CinematicBackground />
        <a
          href="#main"
          className="sr-only rounded-full bg-white px-4 py-2 text-night focus:not-sr-only focus:fixed focus:right-4 focus:top-4 focus:z-[100]"
        >
          پرش به محتوا
        </a>
        <SiteHeader />
        <main id="main" className="relative z-10 pt-24">
          {children}
        </main>
        <SiteFooter />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </body>
    </html>
  );
}
