import type { Doll as Name } from "../../lib/staging";
import type { Cloth } from "./paint";
import type { Shape } from "./people";

export type Look = {
  shape: Shape; size?: number; skin: string; cloth: Cloth;
  /** What covers the chest. A bare chest has only a cloth over one shoulder. */
  top: "shirt" | "blouse" | "bare"; sash?: string;
  hair?: string; style?: "bun" | "topknot" | "short" | "plait"; turban?: string; crown?: boolean; many?: boolean;
  tilak?: "dot" | "line" | "ash"; moustache?: "thin" | "thick"; beard?: string; mask?: string; ring?: boolean; iris?: string;
};
const SKIN = "#a8683c", FAIR = "#bd8354", DARK = "#7d4a2b", BLACK = "#15100e";

// The three suitors are the same person. Only their voices may tell them apart.
export const SUITOR: Look = {
  shape: "man", skin: SKIN, top: "bare", sash: "#9c4a1e", hair: BLACK, style: "topknot", tilak: "ash",
  cloth: { skin: SKIN, skirt: "#e6d3ab", top: "#e6d3ab", trim: "#8f2a12", mark: "#f3b03a", thread: true },
};
const CHILD: Look = {
  shape: "child", size: 0.78, skin: FAIR, top: "shirt", hair: BLACK, style: "topknot", tilak: "dot",
  cloth: { skin: FAIR, skirt: "#d8c49a", top: "#b0281a", trim: "#c98a2a", mark: "#8f1d12" },
};
const BANDIT: Look = {
  shape: "strong", size: 1.02, skin: DARK, top: "shirt", hair: BLACK, style: "short", turban: "#2a1210", mask: "#1d0f12",
  cloth: { skin: DARK, skirt: "#241518", top: "#38191a", trim: "#5c1d14", mark: "#a2512a" },
};

export const LOOKS: Record<Name, Look> = {
  king: {
    shape: "strong", size: 1.06, skin: SKIN, top: "shirt", sash: "#a8721c", crown: true, hair: BLACK, style: "short", moustache: "thick", tilak: "line",
    cloth: { skin: SKIN, skirt: "#e2b040", top: "#6d1220", trim: "#a51f22", mark: "#fff0b8", necklace: true },
  },
  suraj: {
    shape: "man", skin: FAIR, top: "bare", sash: "#d9601a", hair: BLACK, style: "topknot", tilak: "ash",
    cloth: { skin: FAIR, skirt: "#f2dfae", top: FAIR, trim: "#d9601a", mark: "#8f1d12", thread: true },
  },
  chandan: {
    shape: "heavy", size: 1.04, skin: DARK, top: "bare", turban: "#b8301c", hair: BLACK, style: "short", moustache: "thick", tilak: "line",
    cloth: { skin: DARK, skirt: "#1f6b4a", top: DARK, trim: "#f0a92c", mark: "#fff0b8", necklace: true },
  },
  meera: {
    shape: "woman", size: 1.04, skin: FAIR, top: "blouse", hair: BLACK, style: "bun", tilak: "dot", ring: true,
    cloth: { skin: FAIR, skirt: "#b01f16", top: "#d07a14", drape: "#b01f16", trim: "#f0b030", mark: "#fff0b8", necklace: true },
  },
  goddess: {
    shape: "woman", size: 1.42, skin: "#cf9038", top: "blouse", crown: true, many: true, hair: BLACK, style: "plait", tilak: "line", ring: true, iris: "#c98a1e",
    cloth: { skin: "#cf9038", skirt: "#9c0f1c", top: "#0f6b57", drape: "#d97a14", trim: "#ffc93c", mark: "#fff4c8", necklace: true },
  },
  bandit1: BANDIT, bandit2: BANDIT, bandit3: BANDIT,
  maya: {
    shape: "woman", size: 1.02, skin: FAIR, top: "blouse", hair: BLACK, style: "plait", tilak: "dot", ring: true,
    cloth: { skin: FAIR, skirt: "#96205f", top: "#1f7a72", drape: "#96205f", trim: "#ffc545", mark: "#fff0b8", necklace: true },
  },
  suitor1: SUITOR, suitor2: SUITOR, suitor3: SUITOR,
  father: {
    shape: "elder", size: 1.04, skin: SKIN, top: "shirt", sash: "#e9dfc6", turban: "#e0d6be", hair: "#cfc8ba", style: "short", moustache: "thick", beard: "#cfc8ba",
    cloth: { skin: SKIN, skirt: "#e9dfc6", top: "#34506f", trim: "#3d5a80", mark: "#f0b030" },
  },
  son: {
    shape: "man", size: 1.02, skin: SKIN, top: "shirt", turban: "#cf8a18", hair: BLACK, style: "short", moustache: "thin", tilak: "dot",
    cloth: { skin: SKIN, skirt: "#f2e6c4", top: "#2c6e8f", trim: "#e39a1c", mark: "#8f1d12" },
  },
  mother: {
    shape: "crone", size: 0.92, skin: FAIR, top: "blouse", hair: "#a59e96", style: "bun", tilak: "dot", ring: true,
    cloth: { skin: FAIR, skirt: "#45286f", top: "#c4561a", drape: "#45286f", trim: "#f0b030", mark: "#fff0b8", necklace: true },
  },
  daughter: {
    shape: "woman", size: 1.13, skin: FAIR, top: "blouse", hair: BLACK, style: "plait", tilak: "dot", ring: true,
    cloth: { skin: FAIR, skirt: "#1a7053", top: "#b01f16", drape: "#1a7053", trim: "#ffc545", mark: "#fff0b8", necklace: true },
  },
  child1: CHILD, child2: CHILD,
  tara: {
    shape: "woman", size: 1.05, skin: FAIR, top: "blouse", hair: BLACK, style: "bun", tilak: "dot", ring: true,
    cloth: { skin: FAIR, skirt: "#94101a", top: "#b87d18", drape: "#94101a", trim: "#ffc93c", mark: "#ffe9a8", necklace: true },
  },
  husband: {
    shape: "strong", size: 1.01, skin: SKIN, top: "shirt", sash: "#b3202a", turban: "#a81f28", hair: BLACK, style: "short", moustache: "thick", tilak: "line",
    cloth: { skin: SKIN, skirt: "#f2e2b4", top: "#c3943a", trim: "#b3202a", mark: "#fff0b8", necklace: true },
  },
  friend: {
    shape: "man", skin: FAIR, top: "shirt", hair: BLACK, style: "topknot", moustache: "thin", tilak: "dot",
    cloth: { skin: FAIR, skirt: "#dfe6e4", top: "#2f6f78", trim: "#2f6f78", mark: "#f0b030" },
  },
  yogi: {
    shape: "gaunt", size: 1.08, skin: DARK, top: "bare", sash: "#b4481a", hair: "#6d655c", style: "topknot", moustache: "thick", beard: "#6d655c", tilak: "ash", iris: "#8a5a1a",
    cloth: { skin: DARK, skirt: "#a8421a", top: DARK, trim: "#7a2a10", mark: "#2a1210", thread: true },
  },
};
