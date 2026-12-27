import { Mesh, Vector3, type IUniform, type Material, type Object3D } from "three";

type Shader = Parameters<Material["onBeforeCompile"]>[0];
/** What the shaders of one person share. `shown` is 0 when nobody is there and 1 when he is all there. `sway` moves the foot of the skirt: sideways, round and forwards, in metres. */
export type Veil = { shown: IUniform<number>; sway: IUniform<Vector3> };
export const veil = (): Veil => ({ shown: { value: 1 }, sway: { value: new Vector3() } });

const NOISE = `
varying vec3 vVeil; uniform float shown;
float veilDice(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float veilCloud(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(veilDice(i), veilDice(i+vec3(1,0,0)), f.x), mix(veilDice(i+vec3(0,1,0)), veilDice(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(veilDice(i+vec3(0,0,1)), veilDice(i+vec3(1,0,1)), f.x), mix(veilDice(i+vec3(0,1,1)), veilDice(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
const BURN = `#include <emissivemap_fragment>
  if (shown < 1.) {
    float veilAt = vVeil.y * .3 + veilCloud(vVeil * 26.) * .3 + veilCloud(vVeil * 9.) * .18, veilEdge = shown * 1.12 - veilAt;
    if (veilEdge < 0.) discard;
    totalEmissiveRadiance += vec3(2.4, .62, .07) * (1. - smoothstep(0., .075, veilEdge)) * smoothstep(1., .8, shown);
  }`;

/** Lets a material burn into view and out again, from the feet up, like paper with an ember edge. */
function burns(material: Material, { shown, sway }: Veil, hangs: [top: number, hem: number] | null) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader: Shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { shown, sway, hangs: { value: hangs } });
    const swings = hangs ? `
      { float low = clamp((hangs.x - position.y) / (hangs.x - hangs.y), 0., 1.); low *= low;
        transformed.xz += low * (sway.xz + sway.y * vec2(position.z, -position.x)); }` : "";
    shader.vertexShader = `varying vec3 vVeil; uniform vec3 sway; uniform vec2 hangs;\n${shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\nvVeil = position;${swings}`)}`;
    shader.fragmentShader = `${NOISE}\n${shader.fragmentShader.replace("#include <emissivemap_fragment>", BURN)}`;
  };
  material.customProgramCacheKey = () => `${key} veil ${hangs ? "hangs" : ""}`;
}

/** Covers everything one person is made of. Materials that others use too, such as gold, are copied first. */
export function cover(things: Object3D[], own: Veil, shared: Set<Material>, skirt: Material, hangs: [top: number, hem: number]) {
  const mine = new Map<Material, Material>();
  const covered = (material: Material) => {
    let m = mine.get(material);
    if (!m) {
      m = shared.has(material) ? material.clone() : material;
      burns(m, own, material === skirt ? hangs : null);
      mine.set(material, m);
    }
    return m;
  };
  for (const thing of things) thing.traverse(o => {
    if (o instanceof Mesh) o.material = Array.isArray(o.material) ? o.material.map(covered) : covered(o.material);
  });
}
