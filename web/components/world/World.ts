import {
  ACESFilmicToneMapping, AdditiveBlending, Color, DepthTexture, DirectionalLight, FogExp2, Group, HalfFloatType, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, CylinderGeometry, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Scene, ShaderMaterial,
  SphereGeometry, Sprite, SpriteMaterial, SpotLight, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, Euler,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Mouth } from "../../lib/lips";
import { cueOf, isReaction, tableauAt, TREE, type Doll as Name, type HeadSpot, type Place, type Prop, type Shot, type Tableau } from "../../lib/staging";
import { BetaalDoll, HOLD } from "./betaal";
import { damp, Doll, GOLD, lacquer, mesh } from "./dolls";
import { Embers, Flames } from "./fire";
import { BRANCH, forest, sky, type Forest } from "./forest";
import { Lens } from "./lens";
import { mugguTexture, softTexture } from "./paint";
import type { People } from "./people";
import { PROPS, pyre, type Thing } from "./props";
import { limb, points } from "./shape";
import { bake, fabric, type Surfaces } from "./surfaces";

export type Moment = {
  line: string | null;
  torches: number;
  /** A voice has started, so the flames shiver. */
  stirred: boolean;
  /** Someone is speaking this line right now. */
  speaking: boolean;
  /** In the grief scene: the man who is speaking, or the one being pointed at. */
  lit: number | null;
};
export type Picture = { graphics: "auto" | "best" | "fast"; brightness: number; calm: boolean };
type Options = {
  people: People;
  picture: Picture;
  /** The shape of Betaal's mouth right now, read from the sound. */
  mouth(): Mouth;
  onMen(places: number[]): void;
};

const SUITORS: Name[] = ["suitor1", "suitor2", "suitor3"];
const EVERYONE: Name[] = [
  "king", "suraj", "chandan", "meera", "goddess", "bandit1", "bandit2", "bandit3", ...SUITORS, "maya", "father", "son", "mother", "daughter", "child1", "child2",
  "tara", "husband", "friend", "yogi",
];
const TORCHES: Record<Place, [x: number, z: number][]> = {
  clearing: [[-2.7, -2.3], [0, -3.1], [2.7, -2.3]],
  tree: [[TREE[0] - 3.1, -1.5], [TREE[0] + 3, -1.6], [TREE[0] + 4.1, 0.3]],
  path: [[-1.7, -1.9], [0.2, -2.3], [2.1, -1.9]], // these keep up with the King
};
const MOON: Record<Place, [number, number, number]> = { tree: [-0.045, 0.045, -1], path: [0.1, 0.24, -1], clearing: [0.24, 0.27, -1] };
/** How wide the moon is, as the cosine of half its angle. It is huge behind his tree. */
const RIM: Record<Place, number> = { tree: 0.984, path: 0.996, clearing: 0.996 };
const FIRES: [x: number, z: number][] = [[-11, -14], [10.5, -16], [21, -11], [31, -13], [47, -12], [-6, 21]];
const LAMPS = 18, FOV = 32, rad = MathUtils.degToRad;
const NIGHT = new Color("#0a1c24"), MORNING = new Color("#c9764a");

type Travelling = { from: Vector3; turn: Quaternion; progress: number; key: string };

/** The whole 3D scene. It is told which line is being spoken, and works out the rest from the staging. */
export class World {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.6, 200); // nothing closer is drawn, so a hanging root never fills the screen
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private lens: Lens;
  private surfaces: Surfaces;
  private forest: Forest;
  private dolls = new Map<Name, Doll>();
  private heads = new Map<Name, Travelling>();
  private things = new Map<Prop, Thing & { size: number }>();
  private betaal: BetaalDoll;
  private sky = sky();
  private flames = new Flames(3 + LAMPS + FIRES.length * 3);
  private embers = [new Embers(90, [11, 5, 9]), new Embers(70, [30, 7, 12], [0.7, 1.1, 0.8], 20)];
  private burstSparks = new Embers(160, [3.4, 4, 3.4], [3, 1.7, 0.4], 46);
  private torches: { root: Group; light: PointLight; power: number }[] = [];
  private key = new SpotLight("#ffc182", 0, 40, 0.62, 0.85, 1.4);
  private moon = new DirectionalLight("#86b4cc", 1.5);
  private hemi = new HemisphereLight("#3e6878", "#6a3a1c", 0.7);
  private flash = new PointLight("#ffcf6a", 0, 16, 1.6);
  private muggu: Mesh<PlaneGeometry, ShaderMaterial>;
  private puffs: { sprite: Sprite; age: number }[] = [];
  private mist: Sprite[] = [];

  private moment: Moment = { line: null, torches: 3, stirred: false, speaking: false, lit: null };
  private interrupted: string | null = null;
  private lineBegan = 0;
  private walked = 0;
  private place: Place | null = null;
  private bursts = 0;
  private burstAge = 99;
  private light = 1;
  private dawn = 0;
  private fade = 1; // 1 is black
  private look = new Vector3();
  private eye = new Vector3();
  private shift = new Vector2();
  private time = 0;
  private last = 0;
  private frame = 0;
  private slow = 0;
  private counted = 0;
  private ratio = 1;
  private picture: Picture;
  private size = new Vector2(1, 1);
  private watcher: ResizeObserver;

  /** Throws if the browser can't draw 3D. */
  constructor(private canvas: HTMLCanvasElement, private options: Options) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.picture = options.picture;
    this.surfaces = bake(this.renderer);
    this.betaal = new BetaalDoll(this.surfaces, options.people);
    this.forest = forest(this.surfaces);
    this.lens = new Lens(this.camera);
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2, depthTexture: new DepthTexture(4, 4) }));
    this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.42, 0.65, 1);
    // The glow is blurry anyway, so it is drawn at half size.
    const { setSize } = this.bloom;
    this.bloom.setSize = (w, h) => setSize.call(this.bloom, w / 2, h / 2);
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, brightness: { value: 1 }, fade: { value: 1 }, dawn: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time, fade, dawn, brightness; varying vec2 vUv;
        void main(){ vec3 c = pow(texture2D(tDiffuse, vUv).rgb, vec3(1./brightness)); vec2 q = vUv-.5;
          float grey = dot(c, vec3(.3,.59,.11));
          c = mix(c, c*vec3(.86,1.04,1.1), (1.-smoothstep(0.,.35,grey))*(1.-dawn)*.8);
          c *= mix(1., smoothstep(.98,.28,length(q*vec2(1.,.92))), .8);
          c += (fract(sin(dot(vUv*vec2(913.7,517.3)+fract(time)*7., vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
          gl_FragColor = vec4(c*(1.-fade), 1.); }`,
    });
    for (const pass of [new RenderPass(this.scene, this.camera), this.lens, this.bloom, new OutputPass(), this.grade]) this.composer.addPass(pass);

    this.scene.fog = new FogExp2(NIGHT.clone(), 0.043);
    this.scene.environment = this.reflections();
    this.scene.environmentIntensity = 0.5;
    this.scene.add(this.sky, this.forest.root, this.betaal.root, this.flames.mesh, this.hemi, this.key, this.key.target, this.moon, this.moon.target, this.flash);
    this.embers[0].points.position.set(0, 0.2, -1);
    this.scene.add(this.burstSparks.points, ...this.embers.map(e => e.points));

    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(2048, 2048);
    Object.assign(this.moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 34 });
    this.moon.shadow.bias = -0.0006;
    this.moon.shadow.normalBias = 0.03;
    this.moon.shadow.radius = 3;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, { near: 1, far: 20 });
    this.key.shadow.bias = -0.0025;
    this.key.shadow.normalBias = 0.05;
    this.key.shadow.radius = 4;

    const { bark } = this.surfaces, wood = new MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, color: "#e6cdb4", roughness: 0.92 }), cloth = fabric(this.surfaces, "#1d0f08");
    const pole = limb(points([[0, 0, 0], [0.012, 0.7, 0.01], [-0.008, 1.5, 0], [0, 2.1, 0]]), t => 0.036 + t * 0.014, { sides: 12, rings: 16, gnarl: 0.12, tile: 0.3 });
    for (let i = 0; i < 3; i++) {
      const root = new Group(), light = new PointLight("#ff8b36", 0, 13, 1.7);
      root.add(mesh(pole, wood), mesh(limb(points([[0, 1.94, 0], [0, 2.1, 0], [0, 2.26, 0]]), t => 0.062 + 0.035 * Math.sin(t * 2.6), { sides: 14, rings: 14, gnarl: 0.22, tile: 0.2 }), cloth), mesh(new CylinderGeometry(0.075, 0.066, 0.035, 20), GOLD, 0, 1.94));
      light.position.y = 2.45;
      root.add(light);
      this.scene.add(root);
      this.torches.push({ root, light, power: 1 });
    }

    this.muggu = new Mesh(new PlaneGeometry(9.6, 9.6, 1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: mugguTexture() }, drawn: { value: 0 }, warm: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `uniform sampler2D map; uniform float drawn, warm; varying vec2 vUv;
        void main(){ vec2 q = vUv-.5; float r = length(q)*2., a = atan(q.x,-q.y)/6.2832+.5; float ink = texture2D(map, vUv).a;
          float edge = drawn*1.35 - r*.55 - a*.35; float on = smoothstep(0.,.05,edge); float hot = on*(1.-smoothstep(.0,.16,edge));
          gl_FragColor = vec4((vec3(1.,.74,.45)*(.2+.62*warm*exp(-r*r*.5)) + vec3(3.,1.4,.3)*hot), ink*on*.82); }`,
    }));
    this.muggu.position.y = 0.022;
    this.muggu.renderOrder = 1;
    this.scene.add(this.muggu);
    const clay = lacquer("#9a4a22"), dish = new SphereGeometry(0.1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1);
    for (let i = 0; i < LAMPS; i++) {
      const [x, z] = this.lamp(i);
      this.scene.add(mesh(dish, clay, x, 0.06, z));
    }
    for (const [x, z] of FIRES) {
      const logs = pyre(this.surfaces);
      logs.position.set(x, 0, z);
      this.scene.add(logs);
    }

    const soft = softTexture();
    for (let i = 0; i < 26; i++) {
      const sprite = new Sprite(new SpriteMaterial({ map: soft, color: "#b08a62", transparent: true, depthWrite: false, opacity: 0 }));
      this.scene.add(sprite);
      this.puffs.push({ sprite, age: 99 });
    }
    for (let i = 0; i < 16; i++) {
      const sprite = new Sprite(new SpriteMaterial({ map: soft, color: "#5f8791", transparent: true, depthWrite: false, opacity: 0.075 }));
      sprite.scale.set(13 + (i % 4) * 3, 2.2 + (i % 3) * 0.7, 1);
      sprite.position.set(-22 + i * 4.8, 0.7 + (i % 3) * 0.3, -6.5 - (i % 5) * 2.4);
      this.scene.add(sprite);
      this.mist.push(sprite);
    }
    const halo = new Sprite(new SpriteMaterial({ map: soft, color: "#2d5560", blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5, fog: false }));
    halo.scale.setScalar(26);
    halo.position.set(9, 11, -58);
    this.scene.add(halo);

    window.addEventListener("pointermove", this.follow);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(canvas);
    this.adjust(options.picture);
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Applies the player's settings. "auto" starts sharp, and watchSpeed eases it off if it has to. */
  adjust(picture: Picture) {
    const { graphics } = (this.picture = picture), fast = graphics === "fast", touch = matchMedia("(pointer: coarse)").matches;
    this.ratio = Math.min(devicePixelRatio, fast ? 1 : graphics === "best" ? 2 : touch ? 1.25 : 1.5);
    this.lens.enabled = this.bloom.enabled = !fast;
    this.key.castShadow = !fast;
    this.forest.thin(fast || (graphics === "auto" && touch));
    this.grade.uniforms.brightness.value = picture.brightness;
    this.slow = this.counted = 0;
    this.resize();
  }

  show(moment: Moment) {
    if (moment.line !== this.moment.line) {
      if (this.moment.line && !isReaction(this.moment.line)) this.interrupted = this.moment.line;
      this.lineBegan = this.time;
    }
    this.moment = moment;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener("pointermove", this.follow);
    this.watcher.disconnect();
    this.scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) m.dispose();
    });
    this.surfaces.dispose();
    this.lens.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  /** What shiny things reflect: three fires in front and a cold sky behind. */
  private reflections() {
    const room = new Scene(), glow = (colour: Color, x: number, y: number, z: number, s: number) => {
      const m = new Mesh(new SphereGeometry(s, 12, 8), new MeshBasicMaterial({ color: colour }));
      m.position.set(x, y, z);
      room.add(m);
    };
    room.background = new Color("#0a161c");
    glow(new Color(4.6, 2.3, 0.8), -5, 3, 6, 1.1);
    glow(new Color(3.6, 1.7, 0.55), 6, 2.4, 4, 0.9);
    glow(new Color(1.2, 2.2, 2.8), 0, 7, -7, 2.6);
    const maker = new PMREMGenerator(this.renderer), made = maker.fromScene(room, 0.03).texture;
    maker.dispose();
    return made;
  }

  private pointer = new Vector2();
  private follow = (e: PointerEvent) => {
    if (e.pointerType === "mouse") this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  };

  private lamp(i: number): [x: number, z: number] {
    const a = ((i + 0.5) / LAMPS) * Math.PI * 2;
    return [Math.sin(a) * 4.62, Math.cos(a) * 4.62];
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.size.set(w, h);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
  }

  private doll(name: Name): Doll {
    let doll = this.dolls.get(name);
    if (!doll) {
      doll = new Doll(name, this.surfaces, this.options.people);
      this.dolls.set(name, doll);
      this.scene.add(doll.root, doll.head);
    }
    return doll;
  }

  private puff(x: number, z: number, size: number) {
    for (let i = 0; i < 4; i++) {
      const spare = this.puffs.reduce((a, b) => (b.age > a.age ? b : a));
      spare.age = -i * 0.05;
      spare.sprite.position.set(x + Math.sin(i * 1.7) * 0.3 * size, 0.15, z + Math.cos(i * 1.7) * 0.25 * size);
    }
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const passed = this.last ? now - this.last : 16;
    this.watchSpeed(passed);
    this.last = now;
    // Small steps, so the story keeps up with the voices even when drawing is slow.
    for (let left = Math.min(0.6, passed / 1000); left > 0.001; left -= 0.05) this.step(Math.min(0.05, left));
    this.composer.render();
  };

  /** If the screen isn't smooth, draw fewer pixels. If that isn't enough, drop the camera effects and then the glow. */
  private watchSpeed(ms: number) {
    if (ms > 250 || this.picture.graphics === "best") return; // the tab was in the background, or they asked for the best
    this.slow += ms;
    if (++this.counted < 70) return;
    const average = this.slow / this.counted;
    this.slow = this.counted = 0;
    if (average < 20 || this.time < 4) return;
    const verySlow = average > 27, least = verySlow ? 0.8 : 1;
    if (this.ratio > least) {
      this.ratio = Math.max(least, this.ratio * 0.8);
      this.resize();
    } else if (verySlow) {
      if (this.lens.enabled) this.lens.enabled = false;
      else this.bloom.enabled = false;
    }
  }

  private step(dt: number) {
    this.time += dt;
    const { time, moment } = this, scene = tableauAt(moment.line, time - this.lineBegan, this.interrupted);
    const cut = scene.place !== this.place;
    if (cut) this.fade = this.place ? 1 : this.fade;
    this.place = scene.place;
    this.fade = damp(this.fade, 0, cut ? 0 : 2.6, dt);

    // One doll is made each frame until everybody is ready, so nothing stutters later.
    const missing = EVERYONE.find(name => !this.dolls.has(name));
    if (missing) this.doll(missing);

    this.cast(scene, dt, cut);
    this.moveBetaal(scene, dt, cut);
    this.moveHeads(scene, dt, cut);
    this.dress(scene, dt, cut);
    this.shine(scene, dt, cut);
    this.film(scene.shot, dt, cut);
  }

  private cast(scene: Tableau, dt: number, cut: boolean) {
    const grieving = cueOf(this.moment.line ?? "") === "grief";
    for (const [name, doll] of this.dolls) {
      const spot = scene.cast[name], was = doll.target.here;
      if (spot) {
        const walks = Boolean(spot.walks);
        if (walks) this.walked = cut ? 0 : (this.walked + dt * 0.95) % 22;
        const x = spot.at[0] - (walks ? this.walked : 0);
        if (!was) doll.root.position.set(x, doll.root.position.y, spot.at[1]);
        doll.target = { x, z: spot.at[1], face: rad(spot.face ?? 0), pose: spot.pose ?? "stand", here: true, holds: spot.holds };
        if (walks) doll.root.position.x = x;
      } else {
        doll.target = { ...doll.target, here: false };
      }
      if (cut) doll.place();
      else if (was !== doll.target.here) this.puff(doll.root.position.x, doll.root.position.z, doll.size);
      if (name === "king") doll.carries = scene.betaal.mode === "ride";
      doll.update(dt, this.time, Boolean(spot?.walks));
      const man = SUITORS.indexOf(name);
      if (man >= 0) {
        const lit = grieving && this.moment.lit === man;
        doll.glow((this.lit[man] = damp(this.lit[man], lit ? 1 : 0, 7, dt)));
      }
    }
  }
  private lit = [0, 0, 0];

  private anchor = new Vector3();
  private facing = new Quaternion();

  private moveBetaal(scene: Tableau, dt: number, cut: boolean) {
    const { betaal, anchor, facing } = this, { root } = betaal, how = scene.betaal, king = this.doll("king");
    let size = 0.9;
    if (how.mode === "ride") {
      king.body.updateWorldMatrix(true, false);
      anchor.fromArray(HOLD.at);
      king.body.localToWorld(anchor);
      king.body.getWorldQuaternion(facing).multiply(new Quaternion().setFromEuler(new Euler(HOLD.turn[0], HOLD.turn[1], HOLD.turn[2])));
    } else if (how.mode === "hang") {
      const swing = Math.sin(this.time * 1.1) * 0.07;
      anchor.copy(BRANCH);
      size = 1.26;
      facing.setFromEuler(new Euler(Math.PI + swing * 0.5, Math.PI - 0.2 + Math.sin(this.time * 0.4) * 0.25, swing, "YXZ"));
    } else {
      anchor.set(...how.at);
      if (how.mode === "fly") anchor.y += Math.sin(this.time * 2) * 0.16;
      facing.setFromEuler(new Euler(how.mode === "fly" ? 0.7 : 0, rad(how.mode === "stand" ? how.face ?? 0 : 160), 0, "YXZ"));
    }
    const near = root.position.distanceTo(anchor);
    const rate = cut ? Infinity : how.mode === "fly" ? 1.5 : how.mode === "ride" && near < 0.5 ? 26 : 4.5;
    const part = 1 - Math.exp(-rate * dt);
    root.position.lerp(anchor, cut ? 1 : part);
    root.quaternion.slerp(facing, cut ? 1 : part);
    root.scale.setScalar(damp(root.scale.x, size, cut ? 999 : 5, dt));
    // On the title screen he watches the player's pointer.
    const watching = this.moment.line === null && !this.picture.calm;
    betaal.gaze.set(damp(betaal.gaze.x, watching ? this.pointer.x : 0, 3, dt), damp(betaal.gaze.y, watching ? this.pointer.y : 0, 3, dt));
    Object.assign(betaal.speech, this.options.mouth());
    betaal.update(dt, this.time, how.mode);
    betaal.eyes.color.setRGB(3.4, 1.6, 0.3).multiplyScalar(0.85 + 0.15 * Math.sin(this.time * 3) + (this.moment.stirred ? 1 : 0));
  }

  private to = new Vector3();
  private toTurn = new Quaternion();

  /** Heads are separate from bodies, because in this story they come off. */
  private moveHeads(scene: Tableau, dt: number, cut: boolean) {
    const seated = new Set<Name>();
    for (const [name, doll] of this.dolls) {
      const spot: HeadSpot = scene.heads[name] ?? { on: name };
      const holder = "on" in spot ? this.dolls.get(spot.on) : undefined;
      const { to, toTurn } = this;
      if (holder) {
        holder.neck.updateWorldMatrix(true, false);
        holder.neck.getWorldPosition(to);
        holder.neck.getWorldQuaternion(toTurn);
      } else if ("ground" in spot) {
        to.set(spot.ground[0], 0.05 * doll.size, spot.ground[1]);
        toTurn.setFromEuler(new Euler(0.1, name === "suraj" ? 0.5 : -0.5, name === "suraj" ? 0.35 : -0.3));
      }
      const key = JSON.stringify(spot);
      let trip = this.heads.get(name);
      if (!trip || cut || !doll.root.visible) this.heads.set(name, (trip = { from: to.clone(), turn: toTurn.clone(), progress: 1, key }));
      else if (trip.key !== key) this.heads.set(name, (trip = { from: doll.head.position.clone(), turn: doll.head.quaternion.clone(), progress: 0, key }));
      trip.progress = Math.min(1, trip.progress + dt / ("on" in spot ? 1.5 : 0.75));
      const p = trip.progress, ease = p * p * (3 - 2 * p), high = "on" in spot ? 1.15 : 0.5;
      doll.head.position.lerpVectors(trip.from, to, ease);
      doll.head.position.y += Math.sin(p * Math.PI) * high;
      if (p < 1 && "on" in spot) doll.head.position.z += Math.sin(p * Math.PI) * (name === "suraj" ? 0.7 : -0.5);
      doll.head.quaternion.slerpQuaternions(trip.turn, toTurn, ease);
      if (p < 1) doll.head.rotateY(Math.sin(p * Math.PI) * 1.5);
      doll.head.visible = doll.root.visible;
      if (p === 1 && "on" in spot) seated.add(spot.on);
    }
    for (const [name, doll] of this.dolls) {
      doll.open(this.heads.get(name)!.progress < 1 || "ground" in (scene.heads[name] ?? {}), !seated.has(name));
    }
  }

  private dress(scene: Tableau, dt: number, cut: boolean) {
    for (const name of Object.keys(PROPS) as Prop[]) {
      const at = scene.props[name];
      let thing = this.things.get(name);
      if (!thing) {
        if (!at) continue;
        this.things.set(name, (thing = { ...PROPS[name](this.surfaces), size: 0 }));
        this.scene.add(thing.root);
      }
      if (at) {
        if (thing.size < 0.02) thing.root.position.set(at[0], 0, at[1]);
        thing.root.position.x = damp(thing.root.position.x, at[0], 3, dt);
        thing.root.position.z = damp(thing.root.position.z, at[1], 3, dt);
      }
      thing.size = cut ? (at ? 1 : 0) : damp(thing.size, at ? 1 : 0, 3.4, dt);
      thing.root.visible = thing.size > 0.02;
      if (name === "temple" || name === "eyes") thing.root.position.y = name === "temple" ? (thing.size - 1) * 4.6 : 0;
      else thing.root.scale.setScalar(thing.size);
      if (thing.root.visible) thing.update?.(this.time, dt);
    }
    for (const puff of this.puffs) {
      puff.age += dt;
      const p = MathUtils.clamp(puff.age / 1.3, 0, 1);
      puff.sprite.material.opacity = puff.age < 0 ? 0 : (1 - p) ** 2 * 0.42;
      puff.sprite.scale.setScalar(0.4 + p * 1.8);
      puff.sprite.position.y = 0.15 + p * 0.7;
    }
    this.mist.forEach((m, i) => { m.position.x += Math.sin(this.time * 0.07 + i) * dt * 0.22; });
  }

  private backlight = 1.7;

  private shine(scene: Tableau, dt: number, cut: boolean) {
    const { time, moment } = this, king = this.doll("king").root.position;
    this.light = damp(this.light, scene.light, 3, dt);
    this.dawn = damp(this.dawn, scene.dawn, 0.7, dt);
    let burning = 0;
    this.torches.forEach((torch, i) => {
      const [x, z] = TORCHES[scene.place][i], walks = scene.place === "path";
      torch.root.position.set(x + (walks ? king.x : 0), walks ? 0.25 + Math.sin(time * 1.3 + i * 2) * 0.08 : 0, z + (walks ? king.z : 0));
      const wanted = i < moment.torches ? (moment.stirred ? 0.45 + Math.sin(time * 34 + i) * 0.16 : 1) : 0;
      torch.power = damp(torch.power, wanted, cut ? 999 : wanted ? 9 : 5, dt);
      const flicker = 0.86 + Math.sin(time * 11 + i * 5) * 0.06 + Math.sin(time * 17.3 + i * 9) * 0.08;
      torch.light.intensity = 17 * torch.power * flicker * (0.35 + 0.65 * this.light) * (1 - this.dawn * 0.6);
      this.flames.set(i, torch.root.position.x, torch.root.position.y + 2.17, torch.root.position.z, 0.82, torch.power * flicker);
      burning += torch.power / 3;
    });
    const near = scene.place === "clearing" ? 1 : 0;
    for (let i = 0; i < LAMPS; i++) {
      const [x, z] = this.lamp(i);
      this.flames.set(3 + i, x, 0.09, z, 0.2, near * (0.8 + Math.sin(time * 9 + i * 3) * 0.12) * (0.35 + 0.65 * burning));
    }
    FIRES.forEach(([x, z], i) => {
      for (let k = 0; k < 3; k++) this.flames.set(3 + LAMPS + i * 3 + k, x + (k - 1) * 0.35, 0.35, z + (k % 2) * 0.2, 1.3 + (k === 1 ? 0.7 : 0), 0.75);
    });
    this.flames.update(time);
    this.forest.update(time);
    this.embers[0].points.position.x = scene.place === "clearing" ? 0 : king.x;
    this.embers[1].points.position.set(scene.place === "clearing" ? 0 : king.x, 0.1, -9);
    this.embers[0].update(time, burning);
    this.embers[1].update(time, 0.5 * (1 - this.dawn));

    if (scene.bursts > this.bursts && !cut) this.burstAge = 0;
    this.bursts = scene.bursts;
    this.burstAge += dt;
    const burst = Math.exp(-this.burstAge * 1.7);
    this.flash.position.set(0, 2.7, scene.cast.goddess ? 0.4 : 1.2);
    this.flash.intensity = burst * 42 + (scene.cast.goddess ? 3 + Math.sin(time * 4) * 0.5 : 0);
    this.burstSparks.points.position.set(0, 0, scene.cast.goddess ? -1.4 : 0.2);
    this.burstSparks.update(time * 3, Math.min(1, burst * 1.6 + (scene.cast.goddess ? 0.4 : 0)));

    // The fire in front of the actors. It is why everything darkens when a torch goes out.
    const front = this.to.copy(this.eye).sub(this.look).setY(0).normalize();
    this.key.position.set(this.look.x + front.x * 6 + front.z * 3.4, 5.4, this.look.z + front.z * 6 - front.x * 3.4);
    this.key.target.position.copy(this.look);
    this.key.intensity = (26 + 96 * burning) * this.light * (0.95 + Math.sin(time * 9) * 0.035) * (moment.stirred ? 0.62 : 1);
    this.moon.position.set(this.look.x + 5, 9.5, this.look.z - 9);
    this.moon.target.position.set(this.look.x, 0.6, this.look.z);
    this.moon.color.set("#86b4cc").lerp(new Color("#ffb070"), this.dawn);
    this.backlight = damp(this.backlight, moment.line === null ? 5 : 1.7, cut ? 999 : 2, dt);
    this.moon.intensity = this.backlight + this.dawn * 3;
    this.hemi.intensity = 0.7 + this.dawn * 1.3;
    this.hemi.color.set("#3e6878").lerp(new Color("#ffc59a"), this.dawn);
    this.sky.position.set(this.eye.x, 0, this.eye.z);
    if (cut) {
      this.sky.material.uniforms.moon.value.set(...MOON[scene.place]).normalize();
      this.sky.material.uniforms.rim.value = RIM[scene.place];
    }
    this.sky.material.uniforms.dawn.value = this.dawn;
    this.sky.material.uniforms.time.value = time;
    const fog = this.scene.fog as FogExp2;
    fog.color.copy(NIGHT).lerp(MORNING, this.dawn);
    fog.density = 0.043 - this.dawn * 0.02;
    const { drawn, warm } = this.muggu.material.uniforms;
    drawn.value = cut ? 0 : damp(drawn.value, near, 0.9, dt);
    warm.value = this.light * (0.35 + 0.65 * burning);
    this.grade.uniforms.time.value = time;
    this.grade.uniforms.fade.value = this.fade;
    this.grade.uniforms.dawn.value = this.dawn;
  }

  private film(shot: Shot, dt: number, cut: boolean) {
    const { camera, size } = this, king = this.doll("king");
    const look = this.to.set(...shot.look);
    if (shot.follow === "king") look.add(this.anchor.set(king.root.position.x, 0, king.root.position.z));
    if (shot.follow === "face") look.add(this.betaal.head.getWorldPosition(this.anchor));
    // In the clearing, his face is seen from the side away from the dolls, so none of them block it.
    // Only a little, because the King's crown is on that side.
    const side = this.place === "clearing" ? -0.4 : 1;
    const around = (shot.follow === "face" ? king.target.face + side * rad(shot.from ?? 0) : rad(shot.from ?? 0)) + (this.picture.calm ? 0 : Math.sin(this.time * 0.13) * 0.035 + this.betaal.gaze.x * 0.07);
    const up = rad(shot.up ?? 0), half = Math.tan(rad(FOV / 2)), aspect = size.x / size.y;
    // The words cover the bottom of the screen, so everything has to fit above them.
    const opening = this.moment.line === null, title = opening && aspect > 1.1, tallTitle = opening && !title;
    const words = cueOf(this.moment.line ?? "") === "w2"; // six buttons need more room
    const far = (tallTitle ? 1.12 : 1) * Math.max(shot.tall / 0.7 / 2 / half, shot.wide / aspect / half);
    const eye = this.facingAt.set(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up)).multiplyScalar(far).add(look);
    eye.y = Math.max(0.25, eye.y);

    // A big change of direction is a cut. Anything smaller is one smooth move.
    const swing = cut || this.picture.calm ? 9 : this.facingWas.copy(this.eye).sub(this.look).setY(0).angleTo(this.turnTo.copy(eye).sub(look).setY(0));
    const jump = swing > 0.95, part = jump ? 1 : 1 - Math.exp(-(shot.follow ? 4.5 : 2.4) * dt);
    this.look.lerp(look, part);
    this.eye.lerp(eye, part);
    camera.position.copy(this.eye);
    this.lens.focus = this.eye.distanceTo(this.look);
    camera.lookAt(this.look);
    this.shift.lerp(this.offset.set(title ? -0.2 : 0, title ? 0 : tallTitle ? 0.27 : words && aspect < 1 ? 0.2 : 0.115), jump ? 1 : part);
    camera.setViewOffset(size.x, size.y, this.shift.x * size.x, this.shift.y * size.y, size.x, size.y);
    camera.updateMatrixWorld();

    if (cueOf(this.moment.line ?? "") === "grief") {
      this.options.onMen(SUITORS.map(name => (this.anchor.copy(this.doll(name).root.position).setY(1).project(camera).x + 1) / 2));
    }
  }
  private facingAt = new Vector3();
  private facingWas = new Vector3();
  private turnTo = new Vector3();
  private offset = new Vector2();
}
