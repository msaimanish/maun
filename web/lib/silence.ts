// Decides whether a transcript means the player spoke. When in doubt, they stayed silent.
const FILLERS = new Set(["hmm", "hm", "mm", "um", "uh", "ah", "oh", "हम्म", "हं", "उम", "आह", "ओह"]);
const LAUGH = /^((ha)+h?|(he){2,}h?|(हा)+|(ही){2,}|(हे){2,})$/;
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

export function didSpeak(heard: string, recentLines: string[]): boolean {
  const all = words(heard);
  if (!all.some(w => [...w].length >= 2 && !FILLERS.has(w) && !LAUGH.test(w))) return false;
  return !recentLines.some(line => isEcho(all.join(" "), words(line).join(" ")));
}
