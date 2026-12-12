import { publicOpenGraph, publicTwitter } from "@/lib/publicSocialMetadata";
import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { UserPreferencesBoundary } from "@/components/settings/UserPreferencesBoundary";
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import { AttendanceCameraBoundary } from "@/components/attendance/AttendanceCameraBoundary";
import { absoluteUrl, siteConfig } from "@/lib/site";
import { clerkRouting } from "@/lib/clerkRouting";
import { Suspense } from "react";
import { clerkAppAppearance } from "@/components/ui/entrySurface";
import "./globals.css";
import { publicStrings } from "@/lib/public-i18n/server";
import { publicLanguageTags } from "@/lib/public-i18n/routes";
import { PublicDraftProvider } from "@/components/landing/PublicDraftProvider";

const primaryFontSubsets = [
  "inter-4.001-latin.woff2",
  "manrope-4.505-latin.woff2",
  "geist-mono-1.701-latin.woff2",
  "noto-sans-devanagari-2.007-devanagari.woff2",
];

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  title: {
    default: siteConfig.homeTitle,
    template: "%s | Lab Lords",
  },
  description: siteConfig.description,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  alternates: {
    canonical: absoluteUrl("/"),
  },
  keywords: [
    "library management software",
    "branch management",
    "seat allocation",
    "fee tracking",
    "student management",
  ],
  openGraph: {
    ...publicOpenGraph,
    type: "website",
    url: absoluteUrl("/"),
    siteName: siteConfig.name,
    title: siteConfig.homeTitle,
    description: siteConfig.description,
  },
  twitter: {
    ...publicTwitter,
    card: "summary_large_image",
    title: siteConfig.homeTitle,
    description: siteConfig.description,

  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const { locale } = await publicStrings();
  return (
    <html lang={publicLanguageTags[locale]} className="dark">
      <head>
        {primaryFontSubsets.map(file => (
          <link key={file} rel="preload" as="font" type="font/woff2" crossOrigin="anonymous" href={`/fonts/application/${file}`} />
        ))}
      </head>
      <body className="antialiased">
        <ClerkProvider
          appearance={clerkAppAppearance}
          signInUrl={clerkRouting.signInUrl}
          signUpUrl={clerkRouting.signUpUrl}
          signInFallbackRedirectUrl="/app"
          signUpFallbackRedirectUrl="/app"
          afterSignOutUrl="/"
        >
          <PublicDraftProvider><UserPreferencesBoundary><AttendanceCameraBoundary>{children}</AttendanceCameraBoundary></UserPreferencesBoundary></PublicDraftProvider>
        </ClerkProvider>
        <Suspense fallback={null}>
          <AnalyticsProvider measurementId={measurementId} />
        </Suspense>
      </body>
    </html>
  );
}
