import type { Metadata } from "next";
import { Report } from "./Report";

export const metadata: Metadata = { title: "Maun report", robots: { index: false, follow: false } };

export default function Page() {
  return <Report />;
}
