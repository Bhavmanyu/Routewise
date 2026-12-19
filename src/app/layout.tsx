import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Instrument_Serif,
  JetBrains_Mono,
} from "next/font/google";
import { MotionProvider } from "@/components/motion/motion-provider";
import { AppHeader } from "@/components/layout/app-header";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RouteWise — Every journey has a better way.",
  description:
    "Multimodal urban mobility intelligence comparing public transport, walking, cycling, and private vehicles across time, cost, and transparent emissions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-[#09090B] text-zinc-100 antialiased">
        <MotionProvider>
          <AppHeader />
          <main className="flex-1">{children}</main>
        </MotionProvider>
      </body>
    </html>
  );
}
