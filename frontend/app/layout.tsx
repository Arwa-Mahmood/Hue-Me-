import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter, Young_Serif } from "next/font/google";
import "./globals.css";
import "./theme.css";
import "./accessibility.css";
import AccessibilityProvider from "@/components/accessibility/AccessibilityProvider";
import ColourVisionFilters from "@/components/accessibility/ColourVisionFilters";
import { APPLY_BEFORE_PAINT } from "@/lib/accessibility";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Brand fonts (same as the login page): served by Next.js itself, so text renders crisp with no flash
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const youngSerif = Young_Serif({
  variable: "--font-young-serif",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hue&Me",
  description: "Find the colours that suit your skin tone",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${youngSerif.variable} h-full antialiased`}
      // The accessibility script below sets attributes on <html> before React loads
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPLY_BEFORE_PAINT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ColourVisionFilters />
        <AccessibilityProvider>{children}</AccessibilityProvider>
      </body>
    </html>
  );
}
