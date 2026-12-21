import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import LenisProvider from "@/components/LenisProvider";
import CustomCursor from "@/components/ui/CustomCursor";
import SentryProvider from "@/components/SentryProvider";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Agent-FAQ | Omnichannel AI Support OS",
  description:
    "Autonomous AI support agent for Discord and Telegram (Slack and the web coming soon). Grounded in your knowledge base with vector search and LangGraph.",
};

export const viewport: Viewport = {
  themeColor: "#050507",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-background text-foreground antialiased overflow-x-hidden">
        <LenisProvider>
          <CustomCursor />
          <SentryProvider>{children}</SentryProvider>
          {/* Subtle film grain so dark surfaces never look flat */}
          <div aria-hidden className="noise-overlay pointer-events-none fixed inset-0 z-[9990]" />
        </LenisProvider>
      </body>
    </html>
  );
}
