import { notFound } from "next/navigation";
import { WorldTest } from "./WorldTest";

/** Shows any line's staging without playing the game. It exists only while developing. */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <WorldTest />;
}
