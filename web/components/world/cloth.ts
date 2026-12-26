import { BufferAttribute, Float32BufferAttribute, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry, type MeshStandardMaterialParameters, type Vector3 } from "three";
import { CLOTH_HEIGHT } from "./paint";
import type { Part, People, Shape } from "./people";
import { limb, v, wrap } from "./shape";
import { bumps, type Surfaces } from "./surfaces";

const ease = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const hill = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));
const ANGLES = 48;

const made = new Map<string, BufferGeometry>();
/** Each shape is cut once and shared. */
export function once(key: string, make: () => BufferGeometry): BufferGeometry {
  if (!made.has(key)) made.set(key, make());
  return made.get(key)!;
}

/** How far the body reaches in every direction at one height. Cloth pulled round it would lie here. */
function girdle(people: People, shape: Shape, y: number, parts: Part[] = ["torso", "legs"], band = 0.017): number[] {
  const at = people.at(shape), reach = new Array<number>(ANGLES).fill(0.03);
  for (const part of parts) for (const i of new Set(people.index(part))) {
    if (Math.abs(at[i * 3 + 1] - y) > band) continue;
    for (let k = 0; k < ANGLES; k++) {
      const a = (k / ANGLES) * Math.PI * 2;
      reach[k] = Math.max(reach[k], at[i * 3] * Math.sin(a) + at[i * 3 + 2] * Math.cos(a));
    }
  }
  return reach.map((r, k) => (r * 2 + reach[(k + 1) % ANGLES] + reach[(k + ANGLES - 1) % ANGLES]) / 4);
}
/** The point where the cloth touches, for one direction. */
function lie(reach: number[], a: number, more: number): [x: number, z: number] {
  const get = (b: number) => {
    const k = (((b / (Math.PI * 2)) * ANGLES) % ANGLES + ANGLES) % ANGLES, i = Math.floor(k), t = k - i;
    return reach[i] * (1 - t) + reach[(i + 1) % ANGLES] * t;
  };
  const h = get(a) + more, side = (get(a + 0.13) - get(a - 0.13)) / 0.26;
  return [h * Math.sin(a) + side * Math.cos(a), h * Math.cos(a) - side * Math.sin(a)];
}

type Skirt = { kind: "sari" | "dhoti"; top: number; hem: number };
/** A sari's skirt or a dhoti. It hangs from the hips, and each half follows a leg. */
export function skirt(people: People, shape: Shape, { kind, top, hem }: Skirt): BufferGeometry {
  return once(`skirt ${shape} ${kind} ${top} ${hem}`, () => {
    const { joints } = people.person(shape), ROWS = 38, sari = kind === "sari", bare = Array.from({ length: ROWS }, (_, i) => girdle(people, shape, hem + (top - hem) * (i / (ROWS - 1))));
    const hipRow = Math.round(((joints.thighL[1] - 0.04 - hem) / (top - hem)) * (ROWS - 1)), hips = bare[hipRow];
    const g = wrap(84, ROWS, (across, up) => {
      const a = (across - 0.5) * Math.PI * 2, away = Math.abs(a), i = Math.round(up * (ROWS - 1)), low = Math.max(0, 1 - i / hipRow), y = hem + (top - hem) * up, loose = ease(0, 0.35, low);
      // Below the hips the cloth falls straight, unless a leg pushes it out.
      const falls = hips.map((h, k) => Math.max(bare[i][k], i > hipRow ? 0 : h * (sari ? 1 - 0.1 * Math.sin(Math.PI * Math.min(1, low * 1.1)) + 0.2 * low ** 3 : 1 - 0.1 * low)));
      let out = 0.008 + 0.003 * ease(0.93, 0.97, up);
      if (sari) out += loose * (0.013 * Math.cos(a * 34) * hill(a, 0.42) + 0.016 * hill(a, 0.5) + 0.007 * Math.sin(a * 9 + y * 6) + 0.005 * Math.sin(a * 21 - y * 9));
      else out += loose * (0.012 * Math.sin(away * 15 + y * 15) + 0.009 * Math.sin(away * 8 - y * 12) + 0.012 * Math.cos(a * 36) * hill(a, 0.3) - 0.035 * hill(a, 0.24) * low - 0.04 * hill(away - Math.PI, 0.3) * low);
      out += 0.004 * Math.sin(a * 17 + 1) * hill(up - 0.9, 0.06); // gathered at the waist
      if (i === 0) out -= 0.022;
      const [x, z] = lie(falls, a, out);
      return [x, y + (i === 0 ? 0.012 : 0), z, across, (up * 0.87) / CLOTH_HEIGHT];
    });
    const at = g.attributes.position, bones: number[] = [], weights: number[] = [], bone = (name: string) => people.names.indexOf(name), knee = joints.shinL[1], hip = joints.thighL[1];
    for (let i = 0; i < at.count; i++) {
      const y = at.getY(i), left = ease(-0.085, 0.085, at.getX(i)), legs = ease(hip + 0.03, hip - 0.16, y), shin = ease(knee + 0.09, knee - 0.09, y);
      if (shin > 0) {
        bones.push(bone("thighL"), bone("thighR"), bone("shinL"), bone("shinR"));
        weights.push(left * (1 - shin), (1 - left) * (1 - shin), left * shin, (1 - left) * shin);
      } else {
        bones.push(bone("hips"), bone("thighL"), bone("thighR"), 0);
        weights.push(1 - legs, legs * left, legs * (1 - left), 0);
      }
    }
    g.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(bones), 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    return g;
  });
}

/** A cord or belt round the waist. */
export function belt(people: People, shape: Shape, y: number, thick: number): BufferGeometry {
  return once(`belt ${shape} ${y} ${thick}`, () => {
    const reach = girdle(people, shape, y), path = Array.from({ length: 41 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2, [x, z] = lie(reach, a, 0.0125);
      return v(x, y - 0.012 * hill((a + Math.PI) % (Math.PI * 2) - Math.PI, 0.7), z);
    });
    return limb(path, () => thick, { sides: 6, rings: 60, tile: 0.1 });
  });
}

/** Cloth over the left shoulder and round to the right hip. Rays from inside the body find where it lies. */
export function sash(people: People, shape: Shape, { wide, off, folds = 0, slope = 0.92, from = -1.75, to = 4.6 }: { wide: number; off: number; folds?: number; slope?: number; from?: number; to?: number }): BufferGeometry {
  return once(`sash ${shape} ${wide} ${off} ${folds} ${slope} ${from} ${to}`, () => {
    const { joints } = people.person(shape), shoulder = joints.upperL, LONG = 72, ACROSS = Math.max(2, Math.round(wide / 0.016));
    const middle = v(0, shoulder[1] - 0.2, shoulder[2]), up = v(Math.cos(slope), Math.sin(slope), 0), over = v(Math.sin(slope), -Math.cos(slope), 0);
    const beside = (i: number) => people.weightOn(i, "upperL", "upperR", "lowerL", "lowerR") < 0.7;
    const far: (number | null)[][] = [], near: number[][] = [], ways: Vector3[] = [];
    for (let i = 0; i < LONG; i++) {
      const t = from + ((to - from) * i) / (LONG - 1), way = v(0, 0, Math.cos(t)).addScaledVector(up, Math.sin(t));
      ways.push(way);
      far.push([]);
      near.push([]);
      for (let k = 0; k < ACROSS; k++) {
        const hit = people.touch(shape, ["torso", "arms"], middle.clone().addScaledVector(over, (k / (ACROSS - 1) - 0.5) * wide - 0.016), way, beside);
        far[i].push(hit && hit.far > 0.04 ? hit.far : null);
        near[i].push(hit?.near ?? -1);
      }
    }
    // Where the arm leaves a hole in the body, the cloth carries on from the skin beside it.
    const fill = (i: number, k: number) => {
      for (let d = 0; d < LONG; d++) for (const [a, b] of [[i, k - d], [i - d, k], [i + d, k], [i, k + d]]) {
        const found = far[a]?.[b];
        if (found) return [found, near[a][b]];
      }
      return [0.15, 0];
    };
    let height = far.map((row, i) => row.map((r, k) => r ?? fill(i, k)[0]));
    const soften = () => height.map((row, i) => row.map((r, k) => (r * 2 + (height[i - 1]?.[k] ?? r) + (height[i + 1]?.[k] ?? r) + (row[k - 1] ?? r) + (row[k + 1] ?? r)) / 6));
    for (let pass = 0; pass < 3; pass++) height = soften();
    const skin = (height = height.map((row, i) => row.map((r, k) => Math.max(r, (far[i][k] ?? 0) - 0.004))));
    // Pulled tight, it skips the hollows.
    for (let pass = 0; pass < 5; pass++) height = height.map((row, i) => row.map((r, k) => {
      const get = (a: number, b: number) => height[Math.min(LONG - 1, Math.max(0, a))][Math.min(ACROSS - 1, Math.max(0, b))];
      return Math.max(skin[i][k], (get(i - 1, k) + get(i + 1, k) + get(i, k - 1) + get(i, k + 1) + r) / 5);
    }));
    for (let pass = 0; pass < 4; pass++) height = soften();
    const at: number[] = [], uv: number[] = [], edge: number[] = [], bones: number[] = [], weights: number[] = [], index: number[] = [];
    // It rests on the shoulder and stays there when the arm drops, or it would tear.
    const rest = new Map([["upperL", "collarL"], ["lowerL", "collarL"], ["upperR", "collarR"], ["lowerR", "collarR"]].map(([arm, collar]) => [people.names.indexOf(arm), people.names.indexOf(collar)]));
    for (let i = 0; i < LONG; i++) for (let k = 0; k < ACROSS; k++) {
      const s = k / (ACROSS - 1), fold = folds * Math.sin(s * 26 + Math.sin(i * 0.12) * 1.5), p = middle.clone().addScaledVector(over, (s - 0.5) * wide - 0.016).addScaledVector(ways[i], height[i][k] + off + fold);
      at.push(p.x, p.y, p.z);
      uv.push(s * wide * 4, (i / LONG) * 5);
      edge.push(Math.min(s, 1 - s) * wide);
      for (const [bone, weight] of people.bonesOf(near[i][k] >= 0 ? near[i][k] : fill(i, k)[1])) {
        bones.push(rest.get(bone) ?? bone);
        weights.push(weight / 255);
      }
      if (i < LONG - 1 && k < ACROSS - 1) {
        const n = i * ACROSS + k;
        index.push(n, n + ACROSS, n + 1, n + 1, n + ACROSS, n + ACROSS + 1);
      }
    }
    const g = limb([v(0, 0, 0), v(0, 1, 0)], () => 0.01); // replaced below, but it has the right kind of parts
    g.setAttribute("position", new Float32BufferAttribute(at, 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.setAttribute("edge", new Float32BufferAttribute(edge, 1));
    g.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(bones), 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  });
}

export type Top = { /** How far down the body it goes. */ bottom: number; /** How far down the arm, where 1 is the elbow. */ sleeve: number; /** Size of the opening at the neck, and how far it dips in front. */ neck: number; dip: number; thick: number };
/** How far inside a blouse or shirt a point is, in metres. Below zero is bare skin. */
export function inside(people: People, shape: Shape, top: Top) {
  const { joints } = people.person(shape), throat = v(...joints.neck).add(v(0, -0.02, 0.01 + top.dip)), a = v(0, 0, 0), b = v(0, 0, 0), p = v(0, 0, 0);
  return (i: number) => {
    p.fromArray(people.at(shape), i * 3);
    const side = p.x > 0 ? "L" : "R", shoulder = a.set(...joints[`upper${side}`]), down = b.set(...joints[`lower${side}`]).sub(shoulder), long = down.length();
    const along = people.weightOn(i, `upper${side}`, `lower${side}`, `hand${side}`) > 0.3 ? p.clone().sub(shoulder).dot(down) / long : -1;
    return Math.min(p.y - top.bottom, Math.hypot(p.x - throat.x, p.z - throat.z, Math.min(0, p.y - throat.y)) - top.neck, top.sleeve * long - along, 0.2);
  };
}

/** A blouse or a shirt, cut from the body itself and moved outwards a little. */
export function top(people: People, shape: Shape, cut: Top): BufferGeometry {
  return once(`top ${shape} ${JSON.stringify(cut)}`, () => {
    const edge = inside(people, shape, cut), tri = [...people.index("torso"), ...people.index("arms")];
    return people.cut(shape, people.keep(tri, i => edge(i) > -0.05), {
      push: (i, p, n) => p.addScaledVector(n, cut.thick * (1 + 0.45 * Math.sin(p.y * 46 + p.x * 21 + Math.sin(p.z * 30) * 2) * ease(0.02, 0.1, edge(i)))),
      extra: { edge },
    });
  });
}

/** Cloth that ends exactly at its hem, however rough the shape under it, with a woven border. */
export function woven(s: Surfaces, colour: string, border: string, more: MeshStandardMaterialParameters & { across?: number; band?: number; metal?: number; /** Drawn as if it were this many metres nearer, so what is under it never pokes through. */ over?: number } = {}): MeshStandardMaterial {
  const { across = 60, band = 0.02, metal = 0.75, over = 0, ...rest } = more;
  const m = new MeshStandardMaterial({ color: colour, roughness: 0.82, normalMap: bumps(s.weave, across), normalScale: rest.normalScale, side: 2, ...rest });
  if (!rest.normalScale) m.normalScale.setScalar(0.14);
  return hem(m, `
    float rib = smoothstep(${(band * 0.22).toFixed(4)}, ${(band * 0.3).toFixed(4)}, vEdge) * (1. - smoothstep(${band.toFixed(4)}, ${(band * 1.08).toFixed(4)}, vEdge));
    vec3 trim = vec3(${new MeshStandardMaterial({ color: border }).color.toArray().map(n => n.toFixed(4)).join(",")});
    diffuseColor.rgb = mix(diffuseColor.rgb, trim, rib);`, `
    metalnessFactor = mix(metalnessFactor, ${metal.toFixed(2)}, rib); roughnessFactor = mix(roughnessFactor, .42, rib);`, undefined, over);
}

/** Cuts a surface off where its \`edge\` drops below zero, and lets the caller colour it by distance from that edge. */
export function hem<M extends MeshStandardMaterial | MeshPhysicalMaterial>(m: M, colour = "", shine = "", cut = "if (vEdge < 0.) discard;", over = 0): M {
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float edge; varying float vEdge;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvEdge = edge;")
      .replace("#include <project_vertex>", over ? `#include <project_vertex>\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * (1. - ${over.toFixed(3)} / length(mvPosition.xyz)), 1.);` : "#include <project_vertex>");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vEdge;")
      .replace("#include <map_fragment>", `#include <map_fragment>\n${cut}\n${colour}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n${shine}`);
  };
  m.customProgramCacheKey = () => cut + colour + shine + over;
  return m;
}
