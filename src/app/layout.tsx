import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "D Coin Network — Obsidian Kinetic Mining & Crypto News",
  description: "Next-gen Web3 Mobile-First Mining PWA and Real-time Crypto News Hub.",
  manifest: "/manifest.json",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "D Coin",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f131d",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${jakarta.className} bg-surface font-sans text-on-surface antialiased min-h-screen selection:bg-primary selection:text-surface`} suppressHydrationWarning>
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}