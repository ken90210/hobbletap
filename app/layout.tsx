import type { Metadata, Viewport } from "next";
import "./globals.css";

const description = "NFC smart cards and digital profiles for businesses and individuals. One tap shares your details, links and socials, with no app needed.";

export const metadata: Metadata = {
  metadataBase: new URL("https://hobbletap.com"),
  title: { default: "Hobble Tap", template: "%s · Hobble Tap" },
  description,
  icons: {
    icon: [{ url: "/favicon-v2.ico", sizes: "48x48" }, { url: "/favicon-96-v2.png", sizes: "96x96", type: "image/png" }, { url: "/logo-mark-v2.png", sizes: "192x192", type: "image/png" }],
    apple: "/apple-touch-icon-v2.png",
  },
  // Link preview card for WhatsApp, iMessage, Facebook, LinkedIn and X
  openGraph: {
    type: "website",
    siteName: "Hobble Tap",
    locale: "en_GB",
    title: "Hobble Tap · One tap shares your whole business",
    description,
    images: [{ url: "/og-image-v2.jpg", width: 1200, height: 630, alt: "Hobble Tap: one tap shares your whole business" }],
  },
  twitter: { card: "summary_large_image", images: ["/og-image-v2.jpg"] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Nunito:wght@600;700;800&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
