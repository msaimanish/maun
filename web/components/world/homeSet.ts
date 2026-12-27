import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, type Texture, Vector3,
} from "three";
import { Embers } from "./fire";
import { BRANCH } from "./forest";
import { Petals } from "./petals";
import { WORD_SHAPE, WORD_Z, wordAt, type Mood } from "./home";
import { softTexture } from "./paint";
import { embered } from "./rangoli";
import { dice, limb, taper, v } from "./shape";
import type { Surfaces } from "./surfaces";

const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return noise(p)*.5 + noise(p*2.1+3.)*.27 + noise(p*4.3+7.)*.15 + noise(p*9.1+1.)*.08; }`;

const WIDE = 1024, TALL = 595, ROOM = 0.76; // the letters fill this much of their picture, and their glow needs the rest

const GAP = 0.17; // extra room before the last letter, because that is where he hangs

/** The picture of the word, softened by three amounts: for its edge, for its carved slope and for its glow. */
function letters(family: string): DataTexture {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE;
  canvas.height = TALL;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.font = `400 400px ${family}`;
  const first = pen.measureText("मौ"), last = pen.measureText("न"), gap = 400 * GAP, left = first.actualBoundingBoxLeft, join = first.width;
  const up = first.actualBoundingBoxAscent, wide = left + join + gap + last.actualBoundingBoxRight, tall = up + Math.max(first.actualBoundingBoxDescent, last.actualBoundingBoxDescent);
  const scale = Math.min((WIDE * ROOM) / wide, (TALL * ROOM) / tall);
  pen.fillStyle = pen.strokeStyle = "#fff";
  pen.lineJoin = "round";
  pen.lineWidth = 2;
  pen.setTransform(scale, 0, 0, scale, (WIDE - wide * scale) / 2 + left * scale, (TALL - tall * scale) / 2 + up * scale);
  for (const [text, x] of [["मौ", 0], ["न", join + gap]] as const) {
    pen.fillText(text, x, 0);
    pen.strokeText(text, x, 0);
  }
  // The line along the top carries on across the gap.
  const { a, e } = pen.getTransform(), edge = Math.round(e + (join - 8) * a);
  pen.resetTransform();
  pen.drawImage(canvas, edge, 0, 1, TALL, edge, 0, Math.ceil((gap + 24) * a), TALL);
  const ink = pen.getImageData(0, 0, WIDE, TALL).data, sharp = Float32Array.from({ length: WIDE * TALL }, (_, i) => ink[i * 4 + 3]);
  const layers = [2, 4, 46].map(r => soften(soften(sharp, r), r)), pixels = new Uint8Array(WIDE * TALL * 4);
  for (let y = 0; y < TALL; y++) for (let x = 0; x < WIDE; x++) for (let k = 0; k < 3; k++) pixels[((TALL - 1 - y) * WIDE + x) * 4 + k] = layers[k][y * WIDE + x];
  return Object.assign(new DataTexture(pixels, WIDE, TALL), { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4, needsUpdate: true });
}
/** Each point becomes the average of its neighbours, across and then down. */
function soften(from: Float32Array, r: number): Float32Array {
  const pass = (a: Float32Array, lines: number, long: number, next: number, step: number) => {
    const b = new Float32Array(a.length);
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      for (let i = -r; i < long; i++) {
        if (i + r < long) sum += a[l * next + (i + r) * step];
        if (i - r - 1 >= 0) sum -= a[l * next + (i - r - 1) * step];
        if (i >= 0) b[l * next + i * step] = sum / (2 * r + 1);
      }
    }
    return b;
  };
  return pass(pass(from, TALL, WIDE, WIDE, 1), WIDE, TALL, 1, WIDE);
}

/** Everything that is only there on the home screen: the giant word, roots, mist, red eyes, a bat and the small rangoli. */
export class HomeSet {
  readonly root = new Group();
  private time = { value: 0 };
  private wind = { value: 1 };
  private sway = 0;
  private word: { root: Group; face: ShaderMaterial; halo: Mesh };
  private mist: { sprite: Sprite; x: number; speed: number; opacity: number }[] = [];
  private eyes: { pair: Group; seed: number }[] = [];
  private bat: Group;
  private wings: Mesh[] = [];
  private rangoli: Mesh<PlaneGeometry, ShaderMaterial>;
  private sparks = new Embers(300, [8, 7, 4], [4.6, 1.6, 0.3], 40);
  private blown = 0;
  private flies = new Embers(90, [9, 2.6, 5], [1.5, 2.1, 0.3], 15);
  private petals = new Petals(54);
  private picture?: Texture;
  private gone = false;

  constructor(surfaces: Surfaces, pattern: Texture) {
    this.word = this.letters();
    this.root.add(this.word.root);

    // Hanging roots, some in front of the letters and some very near the lens.
    const roll = dice(23), bark = new MeshStandardMaterial({ map: surfaces.bark.map, normalMap: surfaces.bark.normalMap, color: "#8d7a68", roughness: 0.95 });
    bark.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { sway: this.time, wind: this.wind });
      shader.vertexShader = "uniform float sway, wind;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float seed = instanceMatrix[3].x*3.7 + instanceMatrix[3].z*2.3, down = -position.y;
        transformed.x += (sin(sway*.8 + seed - down*.5)*.02 + (wind-1.)*.02) * down*down*.55*(.4+wind*.6);
        transformed.z += sin(sway*.63 + seed*1.7 - down*.4)*.014 * down*down*.55*(.4+wind*.6);`);
    };
    const strands = [0, 1, 2].map(() => {
      const bend = () => roll() * 0.16 - 0.08;
      return limb([v(0, 0, 0), v(bend(), -0.8, bend()), v(bend(), -1.7, bend()), v(bend(), -2.6, bend()), v(bend(), -3.3, bend())], taper(0.02 + roll() * 0.012, 0.004), { sides: 6, rings: 22, gnarl: 0.25, tile: 0.3 });
    });
    const hung: [x: number, y: number, z: number, long: number][] = [
      [40.35, 4.6, -2.2, 0.85], [40.75, 4.7, -1.7, 0.66], [41.2, 4.8, -2.3, 0.72], [42.15, 4.7, -2.1, 0.8], [42.7, 4.6, -1.5, 0.9], [43.15, 4.7, -2, 0.7], [43.5, 4.5, -1.2, 0.95],
      [42.55, 3.9, 0.9, 0.62], [40.6, 3.8, 1.2, 0.5], [44.2, 4.2, 3.4, 1.05], [43, 3.6, 4.6, 0.7], [41.6, 3.5, 6.4, 0.82],
    ];
    strands.forEach((strand, k) => {
      const mine = hung.filter((_, i) => i % 3 === k), many = new InstancedMesh(strand, bark, mine.length);
      mine.forEach(([x, y, z, long], i) => many.setMatrixAt(i, new Matrix4().makeRotationY(x * 5).scale(v(0.9, long, 0.9)).setPosition(x, y, z)));
      many.frustumCulled = false;
      this.root.add(many);
    });

    // Low mist, in front of the letters and behind him.
    const soft = softTexture();
    for (let i = 0; i < 9; i++) {
      const front = i % 3 === 2, sprite = new Sprite(new SpriteMaterial({ map: soft, color: front ? "#39525a" : "#6f949e", transparent: true, depthWrite: false, opacity: 0 }));
      sprite.scale.set(3.4 + (i % 4), 0.8 + (i % 3) * 0.35, 1);
      sprite.position.set(0, 0.35 + ((i * 5) % 4) * 0.24, front ? 1.2 : -1.3 - (i % 4) * 0.4);
      this.root.add(sprite);
      this.mist.push({ sprite, x: i * 1.1, speed: 0.1 + (i % 4) * 0.05, opacity: front ? 0.1 : 0.2 });
    }

    const red = new MeshBasicMaterial({ color: new Color(2.8, 0.05, 0.02), fog: false }), eye = new SphereGeometry(0.034, 12, 8).scale(1.35, 0.7, 0.6);
    const watching: [x: number, y: number, z: number, size: number][] = [
      [38.2, 1.6, -4.6, 1.3], [40.55, 0.75, -2.7, 0.8], [43.9, 1.15, -3.4, 1.1], [44.9, 2.3, -5.4, 1.5], [42.9, 0.55, -2.2, 0.75], [37.2, 2.6, -6, 1.6], [41.9, 3.75, -5.5, 1.3], [40.1, 3.3, -5, 1.2], [45.6, 0.9, -4.4, 1.2],
      [41, 1.3, -4.4, 1], [42.35, 1.7, -5.2, 1.15], [42.3, 0.35, -1.5, 0.6],
    ];
    watching.forEach(([x, y, z, size], i) => {
      const pair = new Group();
      for (const side of [-1, 1]) {
        const m = new Mesh(eye, red);
        m.position.x = side * 0.066;
        m.rotation.z = side * 0.35;
        pair.add(m);
      }
      pair.position.set(x, y, z);
      pair.scale.setScalar(size);
      this.root.add(pair);
      this.eyes.push({ pair, seed: i });
    });

    const wing = new BufferGeometry();
    wing.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, 0.05, 0.12, 0.05, 0.09, 0.34, 0, -0.04, 0.24, 0, -0.07, 0.15, 0, -0.03, 0.07, 0, -0.09, 0, 0, -0.04]), 3));
    wing.setIndex([0, 1, 6, 1, 5, 6, 1, 4, 5, 1, 3, 4, 1, 2, 3]);
    const night = new MeshBasicMaterial({ color: "#04080a", side: DoubleSide });
    this.bat = new Group();
    this.bat.add(new Mesh(new SphereGeometry(0.028, 8, 6).scale(0.9, 0.9, 1.9), night));
    for (const side of [1, -1]) {
      const m = new Mesh(wing, night);
      m.scale.x = side;
      this.bat.add(m);
      this.wings.push(m);
    }
    this.bat.scale.setScalar(0.75);
    this.root.add(this.bat);

    this.rangoli = new Mesh(new PlaneGeometry(9.6, 9.6).rotateX(-Math.PI / 2), embered(pattern, this.time));
    this.rangoli.scale.setScalar(0.3);
    this.rangoli.position.set(BRANCH.x + 0.1, 0.05, 0.6);
    this.rangoli.renderOrder = 1;
    this.root.add(this.rangoli);

    this.sparks.points.position.set(BRANCH.x + 4, 0.9, -0.4);
    this.sparks.points.rotation.z = 1.25; // they fly across, not up
    this.flies.points.position.set(BRANCH.x, 0.15, -0.6);
    this.petals.mesh.position.set(BRANCH.x, 0, 0);
    this.root.add(this.sparks.points, this.flies.points, this.petals.mesh);
  }

  private letters() {
    const root = new Group(), plane = new PlaneGeometry(1 / ROOM, 1 / WORD_SHAPE / ROOM), slabs = new InstancedBufferGeometry(), count = 22;
    Object.assign(slabs, { index: plane.index, attributes: plane.attributes });
    // Drawn from the back, so the front face covers the thickness behind it.
    slabs.setAttribute("deep", new InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => 1 - i / (count - 1)), 1));
    slabs.instanceCount = count;
    const uniforms = { map: { value: null as Texture | null }, shown: { value: 0 }, cold: { value: 0 }, flash: { value: 0 }, time: this.time, lantern: { value: new Vector3(0, 0, 0) } };
    const face = new ShaderMaterial({
      uniforms, transparent: true, depthWrite: true,
      vertexShader: `attribute float deep; varying vec2 vUv; varying float vDeep; void main(){ vUv = uv; vDeep = deep; gl_Position = projectionMatrix * modelViewMatrix * vec4(position - vec3(0.,0.,deep*.05), 1.); }`,
      fragmentShader: `uniform sampler2D map; uniform float shown, cold, flash, time; uniform vec3 lantern; varying vec2 vUv; varying float vDeep; ${NOISE}
        void main(){
          vec3 m = texture2D(map, vUv).rgb; if (m.r < .3) discard;
          // The thickness behind the face is only a dark shape. It shows through where the face is chipped.
          if (vDeep > .01) {
            if (m.r < .62 || shown*1.5 - vUv.y*.2 < .95) discard;
            gl_FragColor = vec4(vec3(.018,.04,.05)*(1.3 - vDeep*.6)*(1.+flash*3.), 1.); return; }
          vec2 at = vUv*vec2(4.,3.);
          float big = fbm(at*2.3), chips = fbm(at*9.), grit = fbm(at*23.+5.);
          float edge = m.r - .5 - (chips-.42)*.7*smoothstep(1.,.5,m.g) - smoothstep(.6,.74,big)*.2*smoothstep(1.,.7,m.g);
          float soft = max(fwidth(edge), .02), solid = smoothstep(-soft, soft, edge);
          float come = shown*1.5 - big*.75 - vUv.y*.2, here = smoothstep(0., .3, come);
          float alpha = solid*here; if (alpha < .04) discard;
          vec2 e = vec2(2.5/${WIDE}., 2.5/${TALL}.);
          vec2 slope = vec2(texture2D(map, vUv+vec2(e.x,0.)).g - texture2D(map, vUv-vec2(e.x,0.)).g, texture2D(map, vUv+vec2(0.,e.y)).g - texture2D(map, vUv-vec2(0.,e.y)).g);
          vec2 rough = vec2(fbm(at*9.+vec2(.07,0.)) - chips, fbm(at*9.+vec2(0.,.07)) - chips);
          float crack = smoothstep(.035, .0, abs(fbm(at*3.1+20.)-.5)) * smoothstep(.45,.6,big);
          vec3 n = normalize(vec3(-slope*3.4 - rough*2.6, 1.));
          float moon = max(0., dot(n, normalize(vec3(.5,.82,.3)))), rim = pow(max(0., dot(n, normalize(vec3(.75,-.45,.3)))), 2.);
          vec3 silver = mix(vec3(.5,.7,.76), vec3(.26,.5,.95), cold);
          vec3 c = silver*(.1 + .2*big + 1.25*moon*moon*moon) * (.45 + 1.1*grit) * (1. - .75*crack) + vec3(.6,.22,.05)*rim*.22*(1.-cold);
          c *= mix(.3, 1.15, smoothstep(.12,.72,vUv.y)) * (1. + flash*2.6);
          // Fire still burns inside the cracks. It wakes in a slow wave, from left to right.
          c += vec3(3.4,.8,.1) * crack * here * (.12 + .88*pow(.5+.5*sin(time*1.1 - vUv.x*7.), 3.)) * (1.-cold);
          // The King's torch, sliding along in front of the letters.
          vec2 away = (lantern.xy - vUv)*vec2(1.,${(1 / WORD_SHAPE).toFixed(3)}); float near = exp(-dot(away, away)*26.)*lantern.z;
          c += vec3(2.1,.74,.17)*near*(.16 + max(0., dot(n, normalize(vec3(away*3., .28)))))*(.5 + .8*grit)*(1. - .6*crack);
          c += silver*2.4*here*(1.-here);
          gl_FragColor = vec4(c, alpha); }`,
    });
    const glow = new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `uniform sampler2D map; uniform float shown, cold, flash, time; varying vec2 vUv; ${NOISE}
        void main(){ vec2 at = vUv*vec2(4.,3.); float smoke = fbm(at*1.4 + vec2(time*.05, -time*.07)); float g = texture2D(map, vUv + (smoke-.5)*.05).b;
          gl_FragColor = vec4(mix(vec3(.34,.15,.2), vec3(.08,.2,.46), cold) * g*g*(.35+1.1*smoke) * shown * (.75+flash*2.), 1.); }`,
    });
    const slab = new Mesh(slabs, face), halo = new Mesh(plane, glow);
    slab.frustumCulled = false;
    slab.renderOrder = 1;
    halo.position.z = -0.16;
    root.add(halo, slab);
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-yatra").trim() || "serif";
    void document.fonts.load(`400 400px ${family}`, "मौन").catch(() => []).then(() => {
      if (!this.gone) uniforms.map.value = this.picture = letters(family);
    });
    return { root, face, halo };
  }

  /** Less smoke and mist, for slower devices. */
  thin(on: boolean) {
    this.word.halo.visible = !on;
    this.petals.thin(on);
    this.mist.forEach(({ sprite }, i) => { sprite.visible = !on || i % 2 === 0; });
  }

  /** Puts the word where this shape of screen needs it. */
  fit(aspect: number) {
    const { x, y, wide } = wordAt(aspect);
    this.word.root.position.set(x, y, WORD_Z);
    this.word.root.scale.setScalar(wide);
  }

  update(dt: number, time: number, mood: Record<keyof Mood, { at: number }>, flash: number, bat: number | null, torch: { x: number; y: number; power: number }) {
    this.sway += dt * (0.7 + mood.wind.at * 0.5);
    this.time.value = this.sway;
    this.wind.value = mood.wind.at;
    const { uniforms } = this.word.face, shown = Math.max(0, mood.word.at);
    this.word.root.visible = shown > 0.02 && this.picture !== undefined;
    uniforms.shown.value = shown;
    uniforms.cold.value = mood.cold.at;
    uniforms.flash.value = flash;
    const { position: at, scale } = this.word.root, wide = scale.x / ROOM;
    uniforms.lantern.value.set((torch.x - at.x) / wide + 0.5, ((torch.y - at.y) * WORD_SHAPE) / wide + 0.5, torch.power);
    for (const one of this.mist) {
      one.x = (one.x + dt * one.speed * (0.4 + mood.wind.at)) % 9;
      one.sprite.position.x = BRANCH.x - 4.2 + one.x;
      one.sprite.material.opacity = one.opacity * Math.sin((one.x / 9) * Math.PI);
    }
    for (const { pair, seed } of this.eyes) {
      const open = Math.min(1, Math.max(0, mood.watchers.at * 1.9 - seed * 0.075)), blink = Math.sin(time * 1.3 + seed * 2.4) > 0.975 ? 0.05 : 1;
      pair.visible = open > 0.02;
      pair.scale.y = pair.scale.x * open * blink;
    }
    this.bat.visible = bat !== null && bat < 2.4;
    if (bat !== null) {
      const t = bat / 2.4, flap = Math.sin(time * 24) * 0.7 + 0.15;
      this.bat.position.set(BRANCH.x + 1.7 - t * 3.6, 1.75 + Math.sin(t * 9) * 0.12 + t * 1.9, 1.2 - t * 3.8);
      this.bat.rotation.set(-0.35, -2.4, Math.sin(time * 5) * 0.35);
      this.wings.forEach((m, i) => { m.rotation.z = i ? -flap : flap; });
    }
    this.rangoli.visible = mood.rangoli.at > 0.01;
    this.rangoli.material.uniforms.drawn.value = mood.rangoli.at;
    this.blown += dt * (1 + 9 * mood.sparks.at);
    this.sparks.update(this.blown, Math.min(1, mood.sparks.at * 1.1));
    this.flies.update(time * 0.45, Math.max(0, 1 - mood.cold.at));
    this.petals.update(this.sway, mood.wind.at, Math.max(0, 1 - mood.cold.at));
  }

  dispose() {
    this.gone = true;
    this.picture?.dispose();
  }
}
