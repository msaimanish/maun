// Decides whether a transcript means the player spoke. When in doubt, they stayed silent.
const FILLERS = new Set(["hmm", "hm", "mm", "um", "uh", "ah", "oh", "हम्म", "हं", "उम", "आह", "ओह", "హ్మ్", "హమ్మ్", "హుమ్", "మ్మ్", "ఉమ్", "ఆహ్", "ఓహ్"]);
const LAUGH = /^((ha)+h?|(he){2,}h?|(हा)+|(ही){2,}|(हे){2,}|(హా?)+(హ్)?|(హి|హీ)+|(హె|హే){2,})$/;
const NUKTA = /\u093c/g;

function words(text: string): string[] {
  return text.normalize("NFD").replace(NUKTA, "").toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
}

function pieces(text: string): string[] {
  const letters = [...text];
  if (letters.length <= 3) return [text];
  return letters.slice(2).map((_, i) => letters.slice(i, i + 3).join(""));
}

function isEcho(heard: string, line: string): boolean {
  const parts = pieces(heard);
  return parts.filter(p => line.includes(p)).length >= 0.6 * parts.length;
}

/** Were there words, and whose? "echo" is Betaal's own voice, coming back through the speakers. */
export function whoSpoke(heard: string, recentLines: string[]): "player" | "echo" | null {
  const all = words(heard);
  if (!all.some(w => [...w].length >= 2 && !FILLERS.has(w) && !LAUGH.test(w))) return null;
  return recentLines.some(line => isEcho(all.join(" "), words(line).join(" "))) ? "echo" : "player";
}

export const didSpeak = (heard: string, recentLines: string[]) => whoSpoke(heard, recentLines) === "player";
