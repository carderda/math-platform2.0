import type { Metadata } from "next";
import { Inter, JetBrains_Mono, STIX_Two_Text } from "next/font/google";
import "./globals.css";

const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-mono" });
const sans = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });
const math = STIX_Two_Text({ subsets: ["latin"], weight: ["400"], style: ["normal", "italic"], variable: "--font-math" });

export const metadata: Metadata = { title: "Misconception finder", description: "Linear equations, one step per line" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${mono.variable} ${math.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
