import { MAKER, SIGNATURE } from "../lib/brand";

/** One quiet line, on the menu and under every ending. */
export function Signature() {
  return <p className="signature"><a href={MAKER.link} target="_blank" rel="noreferrer">{SIGNATURE}</a></p>;
}
