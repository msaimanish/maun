const MOST_BYTES = 1_000_000; // about 31 seconds, just over what the browser sends
const BYTES_PER_SECOND = 32_000;

/** Checks that a form field is a sound clip of a sensible size. */
export function readClip(field: FormDataEntryValue | null): Blob | null {
  return field instanceof Blob && field.size <= MOST_BYTES ? field : null;
}

/** Longer clips cost more, so they use up more of the play's calls. */
export function clipWeight(clip: Blob): number {
  return 1 + Math.floor(clip.size / BYTES_PER_SECOND / 10);
}
