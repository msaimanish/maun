/** The scene's code, the two files of the human models and their four skins. */
export const FILES = 7;

/** How much of the world is ready, from 0 to 1. Files take longer than building the people from them. */
export const shareOf = (files: number, people: number) => (files / FILES) * 0.65 + people * 0.35;

/** The torches light one by one, and the third only when everything is ready. */
export const lit = (share: number) => Math.floor(share * 3 + 1e-6);
