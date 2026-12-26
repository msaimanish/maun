import type { Metadata, Viewport } from "next";
import { Tiro_Devanagari_Hindi, Tiro_Telugu } from "next/font/google";
import { MAKER, SITE } from "../lib/brand";
import "./globals.css";

const tiro = Tiro_Devanagari_Hindi({ weight: "400", subsets: ["devanagari", "latin"], variable: "--font-tiro" });
// Its sister. The browser only fetches it when there is Telugu on the screen.
const telugu = Tiro_Telugu({ weight: "400", subsets: ["telugu"], variable: "--font-telugu", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(`https://${SITE}`),
  title: "Maun",
  description: "A five-minute voice game. Stay silent while the ghost tells his tales. Answer only when he asks.",
  authors: [{ name: MAKER.name, url: MAKER.link }],
  creator: MAKER.name,
};
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${tiro.variable} ${telugu.variable}`}>
      <body>{children}</body>
    </html>
  );
}
