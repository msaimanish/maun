import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NoColorSpace, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace,
  Vector2, WebGLRenderTarget, type MeshStandardMaterialParameters, type Texture, type WebGLRenderer,
} from "three";

/** Noise that repeats exactly, so the edges of a tile can't be seen. "size" is how many cells fit across it. */
const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
/** Half a cell is added first, because some graphics cards round mod(3., 3.) to 3 and not 0. */
vec2 tile(vec2 i, vec2 size){ return floor(mod(i+.5, size)); }
float noise(vec2 p, vec2 size){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  #define AT(o) hash(tile(i+o, size)+.17)
  return mix(mix(AT(vec2(0,0)), AT(vec2(1,0)), f.x), mix(AT(vec2(0,1)), AT(vec2(1,1)), f.x), f.y); }
float fbm(vec2 p, vec2 size){ float sum = 0., part = .5; for (int i = 0; i < 5; i++) { sum += part*noise(p, size); p *= 2.; size *= 2.; part *= .5; } return sum/.97; }
/** Distance to the nearest scattered point, and that point's own number. */
vec2 cells(vec2 p, vec2 size){ vec2 i = floor(p), f = fract(p), best = vec2(9.,0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x,y), id = tile(i+o, size)+.17; float a = hash(id), b = hash(id+7.7);
    float d = length(o + vec2(a,b) - f); if (d < best.x) best = vec2(d, hash(id+3.1)); }
  return best; }`;

/** Each returns a colour, and the height of the surface in the last number. */
const RECIPES = {
  // Deep upright cracks, with moss in the damp places.
  bark: { size: [512, 1024], bump: 5, code: `
    float bend = fbm(uv*vec2(6.,4.), vec2(6.,4.));
    vec2 q = uv*vec2(11.,3.) + vec2(bend*1.7, 0.);
    float wide = smoothstep(0., .42, abs(noise(q, vec2(11.,3.))*2.-1.)), thin = smoothstep(0., .5, abs(noise(q*vec2(2.,3.)+3., vec2(22.,9.))*2.-1.));
    float fine = fbm(uv*vec2(48.,24.), vec2(48.,24.)), h = wide*.62 + thin*.25 + fine*.25;
    vec3 c = mix(vec3(.018,.012,.009), vec3(.16,.115,.082), smoothstep(.15,1.05,h)) * (.7+.6*fine);
    c = mix(c, vec3(.045,.062,.026)*(.6+fine), smoothstep(.52,.72, fbm(uv*vec2(4.,6.)+2., vec2(4.,6.)))*.6);
    return vec4(c, h);` },
  // Trodden red earth with small stones.
  soil: { size: [1024, 1024], bump: 2.8, code: `
    float wide = fbm(uv*5., vec2(5.)), fine = fbm(uv*44., vec2(44.));
    vec2 stone = cells(uv*26., vec2(26.)), grit = cells(uv*80., vec2(80.));
    float is = step(.86, stone.y) * smoothstep(.3, .2, stone.x + (fine-.5)*.3), bit = step(.8, grit.y)*smoothstep(.34,.16,grit.x + (fine-.5)*.2);
    float h = wide*.6 + fine*.75 + is*.16 + bit*.05;
    vec3 c = mix(vec3(.05,.026,.015), vec3(.155,.088,.05), smoothstep(.25,.75,wide*.6+fine*.4)) * (.75+.5*fine);
    c = mix(c, vec3(.15,.125,.1)*(.55+.7*fine)*(.6+.6*stone.y), is*.85);
    c = mix(c, vec3(.17,.13,.095), bit*.4);
    return vec4(c, h);` },
  // Old temple stone, stained by rain.
  stone: { size: [512, 512], bump: 1.8, code: `
    float wide = fbm(uv*4., vec2(4.)), fine = fbm(uv*38., vec2(38.)), pit = cells(uv*34., vec2(34.)).x;
    float h = fine*.6 + smoothstep(.02,.16,pit)*.2;
    float rain = smoothstep(.45,.75, fbm(uv*vec2(14.,2.), vec2(14.,2.)));
    vec3 c = mix(vec3(.24,.19,.15), vec3(.42,.35,.28), wide) * (.75+.45*fine);
    return vec4(c*mix(1.,.5,rain), h);` },
  // Threads going over and under.
  weave: { size: [256, 256], bump: 2.2, code: `
    vec2 p = uv*24.; vec2 i = floor(p), f = fract(p)-.5; float over = mod(i.x+i.y, 2.);
    float a = cos(f.x*3.1416)*(over > .5 ? 1. : .45), b = cos(f.y*3.1416)*(over > .5 ? .45 : 1.);
    float h = max(a,b) + (fbm(uv*40., vec2(40.))-.5)*.35; return vec4(vec3(1.), h);` },
  skin: { size: [512, 512], bump: 1.1, code: `
    float pore = smoothstep(.0,.3,cells(uv*90., vec2(90.)).x), soft = fbm(uv*18., vec2(18.));
    return vec4(vec3(1.), pore*.35 + soft*.5);` },
  // A dead man's skin: ash, bruises and veins.
  corpse: { size: [512, 512], bump: 3, code: `
    float wide = fbm(uv*4., vec2(4.)), fine = fbm(uv*30., vec2(30.)), bend = fbm(uv*7.+1.3, vec2(7.));
    float vein = 1.-smoothstep(0.,.075, abs(noise(uv*7.+bend*2.2, vec2(7.))-.5)); float pore = smoothstep(0.,.3,cells(uv*60., vec2(60.)).x);
    vec3 c = mix(vec3(.2,.235,.2), vec3(.44,.46,.38), smoothstep(.3,.7,wide)) * (.7+.55*fine);
    c = mix(c, vec3(.12,.1,.13), smoothstep(.56,.74,bend)*.55); c = mix(c, vec3(.075,.13,.14), vein*.55);
    return vec4(c, fine*.5 + vein*.28 + pore*.2);` },
  hair: { size: [512, 256], bump: 3, code: `
    float a = noise(vec2(uv.x*150. + sin(uv.y*6.2832)*1.2, uv.y*3.), vec2(150.,3.)), b = noise(uv*vec2(60.,2.), vec2(60.,2.));
    float h = a*.65+b*.5; return vec4(vec3(.45+.75*h), h);` },
} as const;

type Name = keyof typeof RECIPES;
export type Surfaces = Record<Name, { map: Texture; normalMap: Texture }> & { dispose(): void };

/** Draws every rough surface once, on the graphics card, when the game opens. So only the skin needs picture files. */
export async function bake(renderer: WebGLRenderer): Promise<Surfaces> {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), square = new Mesh(new PlaneGeometry(2, 2));
  const textures: Texture[] = [], made = {} as Surfaces, sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  scene.add(square);
  square.frustumCulled = false;
  for (const name of Object.keys(RECIPES) as Name[]) {
    const { size: [w, h], bump, code } = RECIPES[name];
    const draw = async (main: string, colour: boolean) => {
      const colorSpace = colour ? SRGBColorSpace : NoColorSpace, target = new WebGLRenderTarget(w, h, { depthBuffer: false, colorSpace });
      const material = new ShaderMaterial({
        depthTest: false, depthWrite: false, uniforms: { size: { value: new Vector2(w, h) } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
        fragmentShader: `uniform vec2 size; varying vec2 vUv; ${NOISE} vec4 surface(vec2 uv){ ${code} } void main(){ ${main} }`,
      });
      square.material = material;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      material.dispose();
      // Read back once, because only an ordinary texture can be reused at several sizes.
      const pixels = new Uint8Array(w * h * 4);
      await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h, pixels); // the page keeps moving meanwhile
      target.dispose();
      const texture = Object.assign(new DataTexture(pixels, w, h), {
        colorSpace, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: sharp, needsUpdate: true,
      });
      textures.push(texture);
      return texture;
    };
    const slope = (bump * 512) / 100;
    made[name] = {
      map: await draw("gl_FragColor = vec4(surface(vUv).rgb, 1.);", true),
      normalMap: await draw(`vec2 e = 1.5/size; float x = surface(vUv+vec2(e.x,0.)).a - surface(vUv-vec2(e.x,0.)).a, y = surface(vUv+vec2(0.,e.y)).a - surface(vUv-vec2(0.,e.y)).a;
        gl_FragColor = vec4(normalize(vec3(-x*${slope.toFixed(2)}, -y*${slope.toFixed(2)}, 1.))*.5+.5, 1.);`, false),
    };
  }
  square.geometry.dispose();
  made.dispose = () => textures.forEach(t => t.dispose());
  return made;
}

/** The same bumps, repeated a different number of times. */
export function bumps(surface: { normalMap: Texture }, across: number, up = across): Texture {
  const copy = surface.normalMap.clone();
  copy.repeat.set(across, up);
  return copy;
}

/** Dyed cloth. */
export const fabric = (s: Surfaces, colour: string, more: MeshStandardMaterialParameters = {}) =>
  new MeshStandardMaterial({ color: colour, roughness: 0.86, normalMap: bumps(s.weave, 9), normalScale: new Vector2(0.3, 0.3), ...more });
