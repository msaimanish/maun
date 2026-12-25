import { notFound } from "next/navigation";
import { MicTest } from "./MicTest";

/** For the quiet-room test. It exists only while developing, never on the public site. */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <MicTest />;
}
