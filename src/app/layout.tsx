import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Parallax — Multimodal Creative QA Studio",
  description:
    "Real-time multimodal Creative QA studio fusing exported campaign artwork, written briefs, and live spoken voice notes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-[#0b0b0d] text-[#f4f2ed] font-sans selection:bg-[#e7d8c1] selection:text-[#0b0b0d]">
        {children}
      </body>
    </html>
  );
}
