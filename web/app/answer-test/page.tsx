import { notFound } from "next/navigation";
import { AnswerTest } from "./AnswerTest";

/** For checking what he understands. It exists only while developing, never on the public site. */
export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <AnswerTest />;
}
