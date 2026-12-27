/** The scene's code, the two files of the human models and their four skins. */
export const FILES = 7;

/** How much of the world is ready, from 0 to 1. Getting the pictures drawn can take as long as the files. */
export const shareOf = (files: number, people: number) => (files / FILES) * 0.45 + people * 0.55;

/** The torches light one by one, and the third only when everything is ready. */
export const lit = (share: number) => Math.floor(share * 3 + 1e-6);

/** What is happening, in the player's words. The files come first, then the people, then the picture. */
export const doing = (share: number) => (share < shareOf(FILES, 0) ? "Loading the game" : share < 0.97 ? "Building the forest" : "Almost ready");
