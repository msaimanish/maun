import { Color, MeshStandardMaterial, ShaderMaterial, type Texture } from "three";

/** It draws itself outwards from the middle, and its newest line is still hot. */
const DRAW = `vec2 q = AT-.5; float r = length(q)*2., a = atan(q.x,-q.y)/6.2832+.5, ink = texture2D(map, AT).a;
  float edge = drawn*1.35 - r*.55 - a*.35, on = smoothstep(0.,.05,edge), hot = on*(1.-smoothstep(.0,.16,edge));`;

/** Rice powder on the ground. The fire and the moon light it, and shadows fall across it. */
export function powder(map: Texture): { material: MeshStandardMaterial; drawn: { value: number } } {
  const drawn = { value: 0 }, material = new MeshStandardMaterial({ map, color: new Color("#cdbb9f"), roughness: 1, transparent: true, depthWrite: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.drawn = drawn;
    shader.fragmentShader = "uniform float drawn;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `${DRAW.replaceAll("AT", "vMapUv")} diffuseColor.a *= ink*on*.88;`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(3.,1.4,.3)*hot;");
  };
  return { material, drawn };
}

/** The same drawing, but in light: gold, with a slow wave of fire running outwards. */
export const embered = (map: Texture, beat: { value: number }) => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { map: { value: map }, drawn: { value: 0 }, beat },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
  fragmentShader: `uniform sampler2D map; uniform float drawn, beat; varying vec2 vUv;
    void main(){ ${DRAW.replaceAll("AT", "vUv")}
      gl_FragColor = vec4(vec3(1.,.56,.2)*(.2+exp(-r*r*.5)) + vec3(3.,1.4,.3)*(hot + .75*pow(.5+.5*sin(r*7.-beat*1.6), 7.)), ink*on*.82); }`,
});
