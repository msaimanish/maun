import type { Metadata, Viewport } from "next";
import { Tiro_Devanagari_Hindi } from "next/font/google";
import "./globals.css";

const tiro = Tiro_Devanagari_Hindi({ weight: "400", subsets: ["devanagari", "latin"], variable: "--font-tiro" });

export const metadata: Metadata = {
  title: "Maun",
  description: "A five-minute voice game. Stay silent while the ghost tells his tales. Answer only when he asks.",
};
export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={tiro.variable}>
      <body>{children}</body>
    </html>
  );
}
