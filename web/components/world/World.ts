import {
  ACESFilmicToneMapping, AdditiveBlending, Color, DirectionalLight, FogExp2, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, CylinderGeometry, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Scene,
  SphereGeometry, Sprite, SpriteMaterial, SpotLight, Vector2, Vector3, WebGLRenderer, Euler,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Mouth } from "../../lib/lips";
import { cueOf, HOME, isReaction, leadAt, tableauAt, TREE, type Doll as Name, type HeadSpot, type Place, type Prop, type Shot, type Spot, type Tableau } from "../../lib/staging";
import type { HomeView } from "../../lib/home";
import { fitting, Sharpness } from "../../lib/speed";
import { BetaalDoll, HOLD, type Acting } from "./betaal";
import { damp, Doll, GOLD, lacquer, mesh } from "./dolls";
import { Embers, Flames } from "./fire";
import { carry, FALLS, RISES, tumble, type Flight } from "./flight";
import { BRANCH, forest, sky, type Forest } from "./forest";
import { Lens } from "./lens";
import { drift, Pull, Spring } from "./motion";
import { mugguTexture, softTexture } from "./paint";
import type { People } from "./people";
import { Pools } from "./pools";
import { PROPS, pyre, type Thing } from "./props";
import { powder } from "./rangoli";
import { fireAt, moonlightAt, MOONS } from "./rig";
import { limb, points } from "./shape";
import { bake, fabric, type Surfaces } from "./surfaces";
import { blinkAt, FOV, glanceAt, Home, WALK, WORD_Z } from "./home";
import { HomeSet } from "./homeSet";
import { rest, Warmer } from "./warmer";

export type Moment = {
  line: string | null;
  torches: number;
  /** A voice has started, so the flames shiver. */
  stirred: boolean;
  /** Someone is speaking this line right now. */
  speaking: boolean;
  /** In the grief scene: the man who is speaking, or the one being pointed at. */
  lit: number | null;
  /** What the home screen is showing, or nothing during a tale. */
  home?: HomeView | null;
};
export type Picture = { graphics: "auto" | "best" | "fast"; brightness: number; calm: boolean };
type Options = {
  people: People;
  picture: Picture;
  /** The shape of Betaal's mouth right now, read from the sound. */
  mouth(): Mouth;
  onMen(places: number[]): void;
  /** How much is made and ready to draw, from 0 to 1. Called until it all is. */
  onPeople(share: number): void;
};

const SUITORS: Name[] = ["suitor1", "suitor2", "suitor3"];
const EVERYONE: Name[] = [
  "king", "suraj", "chandan", "meera", "goddess", "bandit1", "bandit2", "bandit3", ...SUITORS, "maya", "father", "son", "mother", "daughter", "child1", "child2",
  "tara", "husband", "friend", "yogi",
];
const THINGS = Object.keys(PROPS) as Prop[];
const TORCHES: Record<Place, [x: number, z: number][]> = {
  clearing: [[-2.7, -2.3], [0, -3.1], [2.7, -2.3]],
  tree: [[TREE[0] - 3.1, -1.5], [TREE[0] + 3, -1.6], [TREE[0] + 4.1, 0.3]],
  path: [[-1.7, -1.9], [0.2, -2.3], [2.1, -1.9]], // these keep up with the King
};
/** The middle of the light, for the places that stay where they are. */
const AIM = { tree: { x: TREE[0] + 1.2, z: -0.3 }, clearing: { x: -0.9, z: 1 } };
/** How wide the moon is, as the cosine of half its angle. It is huge behind his tree. */
const RIM: Record<Place, number> = { tree: 0.984, path: 0.996, clearing: 0.996 };
const FIRES: [x: number, z: number][] = [[-11, -14], [10.5, -16], [21, -11], [31, -13], [47, -12], [-6, 21]];
const LAMPS = 18, CROWD = 10, rad = MathUtils.degToRad;
/** On the home screen two torches stand clear of the word. The King carries the other one. */
const HOME_TORCHES: [x: number, z: number][] = [[TREE[0] + 4.3, -0.1], [TREE[0] - 9, WALK], [TREE[0] - 3.4, -1.6]], CARRIED = 1;
const HOME_MOON = new Vector3(0.17, 0.11, -1).normalize(), HOME_RIM = 0.989;
const STALE = 5; // after this long without moving, the pointer is forgotten
const NIGHT = new Color("#0a1c24"), DUSK = new Color("#1c0f26"), VIOLET = new Color("#a48cf0"), ICE = new Color("#6aa9e6"), MORNING = new Color("#c9764a");

type Travelling = Flight & { spot: HeadSpot | undefined; lands: boolean };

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
  private muggu: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private drawn: { value: number };
  private pools = new Pools(3 + LAMPS + FIRES.length + 2 * CROWD);
  private puffs: { sprite: Sprite; age: number }[] = [];
  private mist: Sprite[] = [];

  private moment: Moment = { line: null, torches: 3, stirred: false, speaking: false, lit: null };
  private home = new Home();
  private homeSet: HomeSet;
  private atHome = false;
  private held = 0; // for this long the screen stays black, waiting for the tale's first line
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
  private sharpness = new Sharpness(1);
  private ready = false;
  private turn = 0;
  private sharpen = false; // the next cut may draw more pixels
  private jumped = true; // the scene has changed since the last picture
  private picture: Picture;
  private size = new Vector2(1, 1);
  private watcher: ResizeObserver;

  /** Builds the world a piece at a time, so the page never freezes. It fails if the browser can't draw 3D, and stops early if nobody wants it any more. */
  static async open(canvas: HTMLCanvasElement, options: Options, unwanted: () => boolean): Promise<World | null> {
    const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; // asking costs time
    const surfaces = await bake(renderer);
    await rest();
    const woods = forest(surfaces);
    await rest();
    const betaal = new BetaalDoll(surfaces, options.people);
    await rest();
    if (!unwanted()) return new World(canvas, options, { renderer, surfaces, forest: woods, betaal });
    surfaces.dispose();
    renderer.dispose();
    return null;
  }

  private constructor(private canvas: HTMLCanvasElement, private options: Options, made: { renderer: WebGLRenderer; surfaces: Surfaces; forest: Forest; betaal: BetaalDoll }) {
    this.picture = options.picture;
    this.renderer = made.renderer;
    this.surfaces = made.surfaces;
    this.betaal = made.betaal;
    this.forest = made.forest;
    this.lens = new Lens(this.scene, this.camera);
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.composer = new EffectComposer(this.renderer);
    this.bloom = new UnrealBloomPass(new Vector2(256, 256), 0.42, 0.65, 1);
    // The glow is blurry anyway, so it is drawn at half size.
    const { setSize } = this.bloom;
    this.bloom.setSize = (w, h) => setSize.call(this.bloom, w / 2, h / 2);
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, brightness: { value: 1 }, fade: { value: 1 }, dawn: { value: 0 }, rich: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time, fade, dawn, brightness, rich; varying vec2 vUv;
        void main(){ gl_FragColor = texture2D(tDiffuse, vUv);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          vec3 c = pow(gl_FragColor.rgb, vec3(1./brightness)); vec2 q = vUv-.5;
          float grey = dot(c, vec3(.3,.59,.11));
          c = mix(c, c*mix(vec3(.86,1.04,1.1), vec3(1.,.93,1.2), rich), (1.-smoothstep(0.,.35,grey))*(1.-dawn)*.8);
          c = mix(vec3(grey), c, 1.+.13*rich) * mix(vec3(1.), vec3(1.05,1.,.93), rich*smoothstep(.3,.8,grey));
          c *= mix(1., smoothstep(.98,.28,length(q*vec2(1.,.92))), .8);
          c += (fract(sin(dot(vUv*vec2(913.7,517.3)+fract(time)*7., vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
          gl_FragColor = vec4(c*(1.-fade), 1.); }`,
    });
    for (const pass of [this.lens, this.bloom, this.grade]) this.composer.addPass(pass);

    this.scene.fog = new FogExp2(NIGHT.clone(), 0.043);
    this.scene.environment = this.reflections();
    this.scene.environmentIntensity = 0.5;
    this.scene.add(this.sky, this.forest.root, this.betaal.root, this.flames.mesh, this.hemi, this.key, this.key.target, this.moon, this.moon.target, this.flash);
    this.embers[0].points.position.set(0, 0.2, -1);
    this.scene.add(this.burstSparks.points, ...this.embers.map(e => e.points));

    this.sky.renderOrder = 1; // last, so it is only worked out where it shows
    this.moon.castShadow = true;
    this.moon.shadow.autoUpdate = this.key.shadow.autoUpdate = false;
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

    const pattern = mugguTexture(), rice = powder(pattern);
    this.drawn = rice.drawn;
    this.muggu = new Mesh(new PlaneGeometry(9.6, 9.6, 1, 1).rotateX(-Math.PI / 2), rice.material);
    this.muggu.receiveShadow = true;
    this.muggu.position.y = 0.022;
    this.muggu.renderOrder = 1;
    this.scene.add(this.muggu, this.pools.mesh);
    this.homeSet = new HomeSet(this.surfaces, pattern);
    this.homeSet.root.visible = false;
    this.scene.add(this.homeSet.root);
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
    halo.position.set(-14, 13, -58);
    this.scene.add(halo);

    window.addEventListener("pointermove", this.follow);
    window.addEventListener("pointerdown", this.hurry);
    window.addEventListener("keydown", this.hurry);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(canvas);
    this.warmer = new Warmer(this.renderer, this.scene, [this.moon, this.key, this.hemi, this.flash, ...this.torches.map(t => t.light)]);
    this.adjust(options.picture);
    void this.build();
  }

  /** Applies the player's settings. "auto" starts sharp, and watchSpeed eases it off if it has to. */
  adjust(picture: Picture) {
    const { graphics } = (this.picture = picture), fast = graphics === "fast", touch = matchMedia("(pointer: coarse)").matches;
    this.sharpness = new Sharpness(Math.min(devicePixelRatio, fast ? 1 : graphics === "best" ? 2 : touch ? 1.25 : 1.5));
    this.lens.fine = this.bloom.enabled = !fast;
    this.key.castShadow = !fast;
    this.homeSet.thin(fast);
    this.forest.thin(fast || (graphics === "auto" && touch));
    this.grade.uniforms.brightness.value = picture.brightness;
    if (this.ready) this.pace();
    else this.resize();
  }

  /** Times one picture and starts with a sharpness that this computer can keep up. */
  private pace() {
    const { full } = this.sharpness, at = Math.min(1, full), gl = this.renderer.getContext(), seen = new Uint8Array(4);
    this.sharpness.ratio = at;
    this.resize();
    const once = () => {
      const began = performance.now();
      this.draw(true);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, seen); // waits until it has really been drawn
      return performance.now() - began;
    };
    once();
    if (this.picture.graphics === "auto") this.sharpness.ratio = fitting(Math.min(once(), once(), once(), once()), at, full);
    else this.sharpness.ratio = full;
    this.resize();
  }

  /**
   * Gets the home screen ready and makes the people for the tales meanwhile. The menu opens as soon as the home screen can
   * be drawn, and the people are prepared behind it, the King first.
   */
  private async build() {
    const { warmer, options, scene, bloom, known } = this, unwanted = () => this.gone, all = [...EVERYONE, ...THINGS], home = Warmer.drawable(scene);
    warmer.prepare(scene);
    warmer.effects([this.lens.material, bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial], this.grade.material);
    const parts = new Map<Name | Prop, Object3D[]>();
    for (const [i, name] of all.entries()) {
      await rest();
      if (this.gone) return;
      if (i < EVERYONE.length) {
        const { root, head } = this.doll(name as Name);
        parts.set(name, [root, head]);
      } else parts.set(name, [this.thing(name as Prop).root]);
      options.onPeople(((i + 1) / all.length) * 0.45);
    }
    await warmer.ready(share => options.onPeople(0.45 + share * 0.45), unwanted);
    for (let i = 0; i < home.length; i += 12) {
      await rest();
      if (this.gone) return;
      warmer.draw(home.slice(i, i + 12));
      options.onPeople(0.9 + (i / home.length) * 0.09);
    }
    this.step(0.001); // puts everything in its place
    this.pace();
    this.jumped = this.ready = true;
    this.frame = requestAnimationFrame(this.tick);
    options.onPeople(1);

    for (const name of all) {
      for (const part of parts.get(name)!) {
        await rest(20);
        if (this.gone) return;
        warmer.prepare(part);
      }
      await warmer.ready(() => {}, unwanted);
      const things = parts.get(name)!.flatMap(Warmer.drawable);
      for (let i = 0; i < things.length; i += 8) {
        await rest(20);
        if (this.gone) return;
        warmer.draw(things.slice(i, i + 8));
        this.jumped = true; // that used the shadows
      }
      known.add(name);
    }
  }
  private gone = false;
  /** Who and what can be drawn without a pause. The others stay out of sight. */
  private known = new Set<Name | Prop>();
  private warmer: Warmer;

  /** The two shadows take turns, because nobody can see that each is one frame old. */
  private draw(both = this.jumped) {
    this.turn++;
    if (both || this.turn % 2) this.moon.shadow.needsUpdate = true;
    if (both || this.turn % 2 === 0) this.key.shadow.needsUpdate = true;
    this.jumped = false;
    this.composer.render();
  }

  show(moment: Moment) {
    if (moment.line !== this.moment.line) {
      if (this.moment.line && !isReaction(this.moment.line)) this.interrupted = this.moment.line;
      this.lineBegan = this.time;
    }
    this.moment = moment;
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener("pointermove", this.follow);
    window.removeEventListener("pointerdown", this.hurry);
    window.removeEventListener("keydown", this.hurry);
    this.homeSet.dispose();
    this.watcher.disconnect();
    this.scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) m.dispose();
    });
    this.surfaces.dispose();
    this.lens.dispose();
    this.warmer.dispose();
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
  private pointed = -99; // when the pointer last moved
  private follow = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    this.pointed = this.time;
  };
  private hurry = () => this.home.skip();

  private lamp(i: number): [x: number, z: number] {
    const a = ((i + 0.5) / LAMPS) * Math.PI * 2;
    return [Math.sin(a) * 4.62, Math.cos(a) * 4.62];
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.size.set(w, h);
    this.renderer.setPixelRatio(this.sharpness.ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.sharpness.ratio);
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

  private thing(name: Prop) {
    let thing = this.things.get(name);
    if (!thing) {
      this.things.set(name, (thing = { ...PROPS[name](this.surfaces), size: 0 }));
      thing.root.visible = false;
      this.scene.add(thing.root);
    }
    return thing;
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
    this.last = now;
    this.watchSpeed(passed);
    // Small steps, so the story keeps up with the voices even when drawing is slow.
    for (let left = Math.min(0.6, passed / 1000); left > 0.001; left -= 0.05) this.step(Math.min(0.05, left));
    this.draw();
  };

  /** If the screen isn't smooth, draw fewer pixels, and more again once it is. If that isn't enough, drop the camera effects and then the glow. */
  private watchSpeed(ms: number) {
    if (ms > 250 || this.picture.graphics === "best") return; // in the background, or asked for the best
    const change = this.sharpness.frame(ms);
    // Growing takes a moment, so it waits for a cut, where nobody can see it.
    if (change === "size" && this.sharpness.ratio > this.renderer.getPixelRatio()) this.sharpen = true;
    else if (change === "size") this.resize();
    else if (change && this.lens.fine) this.lens.fine = false;
    else if (change) this.bloom.enabled = false;
  }

  private step(dt: number) {
    this.time += dt;
    const { time, moment } = this, home = moment.home ?? null, scene = home ? HOME : tableauAt(moment.line, time - this.lineBegan, this.interrupted);
    const cut = scene.place !== this.place || Boolean(home) !== this.atHome;
    if (cut) {
      this.jumped = true;
      if (this.sharpen) this.resize();
      this.sharpen = false;
      this.fade = this.place ? 1 : this.fade;
      this.held = this.atHome && !home ? 1.5 : 0;
      this.atHome = Boolean(home);
      this.homeSet.root.visible = this.atHome;
    }
    this.place = scene.place;
    this.held = moment.line ? 0 : this.held - dt;
    this.fade = damp(this.fade, 0, cut || this.held > 0 ? 0 : 2.6, dt);
    if (home) this.goHome(home, dt, cut);

    this.cast(scene, dt, cut);
    this.moveBetaal(scene, dt, cut);
    this.moveHeads(scene, dt, cut);
    this.dress(scene, dt, cut);
    this.shine(scene, dt, cut);
    this.film(scene.shot, dt, cut);
  }

  /** The home screen has its own choreography, in home.ts. Here it only meets the scene. */
  private goHome(view: HomeView, dt: number, cut: boolean) {
    const { home, time, size, pointer } = this, aspect = size.x / size.y, { calm } = this.picture, fresh = this.pointed > -99;
    const seen = { view, aspect, calm, pointer: fresh ? ([pointer.x, pointer.y] as [number, number]) : null };
    if (cut) home.enter(view, seen);
    home.step(dt, seen);
    this.homeSet.fit(aspect);
    this.homeSet.update(dt, time, home.mood, home.lightning, home.bat, this.carried);
    this.sky.material.uniforms.star.value = home.star;
    this.fade = home.black;
  }

  private cast(scene: Tableau, dt: number, cut: boolean) {
    const { line, speaking } = this.moment, grieving = cueOf(line ?? "") === "grief", lead = speaking ? leadAt(line, this.time - this.lineBegan) : null;
    const heard = lead && scene.cast[lead] ? this.dolls.get(lead)?.head.position : null;
    for (const [name, doll] of this.dolls) {
      const past = name === "king" && this.atHome && this.known.has("king") ? this.home.walker : null;
      const spot = past ? this.passing : scene.cast[name], was = doll.target.here;
      if (spot) {
        const walks = Boolean(spot.walks);
        if (past) Object.assign(spot, { at: [past.x, WALK], face: past.way * 90 });
        else if (walks) this.walked = cut ? 0 : this.walked + dt * 0.95;
        if (this.walked >= 22) {
          // The path starts again. He takes his rider along, and the dark hides the join.
          this.walked -= 22;
          this.betaal.root.position.x += 22;
          this.fade = Math.max(this.fade, 0.75);
        }
        const x = spot.at[0] - (walks && !past ? this.walked : 0);
        const { target } = doll;
        target.x = x;
        target.z = spot.at[1];
        target.face = rad(spot.face ?? 0);
        target.pose = spot.pose ?? "stand";
        target.here = true;
        target.holds = spot.holds;
        if (!was && !cut && !past) doll.enter();
        if (walks) doll.root.position.x = x;
      } else {
        doll.target.here = false;
      }
      if (name === "king") {
        doll.carries = scene.betaal.mode === "ride";
        doll.staff = past !== null;
      }
      if (cut || (this.atHome && was !== doll.target.here)) doll.place();
      else if (was !== doll.target.here) this.puff(doll.root.position.x, doll.root.position.z, doll.size);
      doll.watch = name === lead ? null : heard ?? null;
      doll.tells = name === lead;
      doll.calm = this.picture.calm;
      doll.update(dt, this.time, Boolean(spot?.walks));
      if (!this.known.has(name)) doll.root.visible = false;
      const man = SUITORS.indexOf(name);
      if (man >= 0) {
        const lit = grieving && this.moment.lit === man;
        doll.glow((this.lit[man] = damp(this.lit[man], lit ? 1 : 0, 7, dt)));
      }
    }
  }
  private lit = [0, 0, 0];
  /** The King on the home screen, and the fire he carries. */
  private passing: Spot = { at: [0, WALK], face: 90, walks: true };
  private carried = { x: 0, y: 2.3, power: 0 };

  private anchor = new Vector3();
  private facing = new Quaternion();

  private target = new Vector3();
  private acting: Acting = { fold: 0, reach: 0, tilt: 0, smile: 0, eyes: 1, gape: 0, wind: 1, blink: 0, target: this.target };
  private wanders = new Vector2();

  /** He hangs by his feet and swings from the ankles, always turned towards the player. */
  private hangAtHome(dt: number, cut: boolean) {
    const { betaal, home, time, camera, pointer, target, acting } = this, { root } = betaal, { mood } = home, { calm } = this.picture;
    const eye = this.anchor.set(home.eye[0].at, home.eye[1].at, home.eye[2].at), sway = calm ? 0.25 : 1, drop = Math.max(0, mood.drop.at);
    root.position.copy(BRANCH).lerp(this.to.copy(eye).add(this.lunge), drop);
    root.scale.setScalar(1.26);
    root.rotation.set(
      Math.PI + mood.swing.at + Math.sin(time * 1.13) * 0.022 * sway + (mood.wind.at - 1) * 0.01 * Math.sin(time * 2.7),
      Math.PI + Math.atan2(eye.x - BRANCH.x, eye.z - BRANCH.z) * 0.85 + Math.sin(time * 0.37) * 0.09 * sway,
      Math.sin(time * 1.1) * 0.05 * sway + (mood.wind.at - 1) * 0.02 * Math.sin(time * 1.9), "YXZ");

    // Where the player points, or a glance of his own.
    const idle = time - this.pointed, glance = glanceAt(time), busy = idle < STALE;
    this.wanders.set(busy ? pointer.x : glance[0], busy ? pointer.y : glance[1]);
    const near = this.gazeAt.set(this.wanders.x, -this.wanders.y, 0.5).unproject(camera).sub(camera.position).normalize();
    near.multiplyScalar(eye.distanceTo(BRANCH) * 0.45).add(camera.position);
    if (home.stares || (!busy && Math.abs(glance[0]) < 0.06)) near.copy(camera.position);
    // The King matters more than anything the player does.
    if (home.walker && this.known.has("king") && !home.stares) near.copy(this.doll("king").head.position);
    target.lerp(near, cut ? 1 : 1 - Math.exp(-16 * dt));

    for (const key of ["fold", "reach", "tilt", "smile", "eyes", "gape", "wind"] as const) acting[key] = mood[key].at;
    acting.blink = home.arrives ? 0 : blinkAt(time);
    betaal.acting = acting;
    Object.assign(betaal.speech, this.options.mouth());
    betaal.gaze.set(0, 0);
    betaal.update(dt, time, "hang");
    betaal.eyes.color.setRGB(3.4, 1.6 - mood.cold.at * 1.1, 0.3 - mood.cold.at * 0.2).multiplyScalar(Math.max(0, mood.eyes.at) * (0.9 + 0.1 * Math.sin(time * 3)));
  }
  private lunge = new Vector3(0, 2.08, -0.72);
  private gazeAt = new Vector3();

  private moveBetaal(scene: Tableau, dt: number, cut: boolean) {
    if (this.atHome) return this.hangAtHome(dt, cut);
    this.betaal.acting = null;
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
    this.whisper(dt, how.mode === "ride");
    betaal.eyes.color.setRGB(3.4, 1.6, 0.3).multiplyScalar(0.85 + 0.15 * Math.sin(this.time * 3) + (this.moment.stirred ? 1 : 0));
  }

  private closer = new Spring();
  private cocked = new Spring();
  /** On the King's back he leans in to speak, draws back to listen, and starts when somebody makes a sound. */
  private whisper(dt: number, riding: boolean) {
    const { betaal, closer, cocked, time, picture, moment: { stirred } } = this, { open, round, wide } = betaal.speech, talks = Math.min(1, (open + round + wide) * 3);
    this.talked = damp(this.talked, talks, talks > this.talked ? 6 : 1.2, dt);
    const much = riding && !picture.calm ? 1 : 0;
    this.pull.set(5, 0.75, dt);
    this.pull.move(closer, much * (stirred ? -0.13 : this.talked * 0.12 - 0.03));
    this.pull.move(cocked, much * (stirred ? 0.12 : this.talked * drift(time * 0.9, 5) * 0.09));
    betaal.head.rotation.set(closer.at, cocked.at * 0.6, cocked.at);
  }
  private talked = 0;

  private to = new Vector3();
  private toTurn = new Quaternion();

  private seated = new Set<Name>();
  private lying = new Euler();

  /** Heads are separate from bodies, because in this story they come off. */
  private moveHeads(scene: Tableau, dt: number, cut: boolean) {
    const { to, toTurn, seated } = this;
    seated.clear();
    for (const [name, doll] of this.dolls) {
      const spot = scene.heads[name], onto = !spot ? name : "on" in spot ? spot.on : null, holder = onto && this.dolls.get(onto), way = name === "suraj" ? 1 : -1;
      if (holder) {
        holder.neck.updateWorldMatrix(true, false);
        holder.neck.getWorldPosition(to);
        holder.neck.getWorldQuaternion(toTurn);
      } else if (spot && "ground" in spot) {
        to.set(spot.ground[0], 0.05 * doll.size, spot.ground[1]);
        toTurn.setFromEuler(this.lying.set(0.1, way * 0.5, way * 0.33));
      }
      let trip = this.heads.get(name);
      if (!trip) this.heads.set(name, (trip = { from: new Vector3(), turn: new Quaternion(), gone: 99, spot, lands: false }));
      if (cut || !doll.root.visible) trip.gone = 99;
      else if (trip.spot !== spot) {
        trip.from.copy(doll.head.position);
        trip.turn.copy(doll.head.quaternion);
        // One head goes first, so they don't move like a pair of puppets.
        trip.gone = holder && name === "chandan" ? -0.2 : 0;
        trip.lands = true;
      }
      trip.spot = spot;
      trip.gone += dt;
      const { position, quaternion } = doll.head, flying = trip.gone < (holder ? RISES : FALLS);
      if (!flying) {
        position.copy(to);
        quaternion.copy(toTurn);
        if (trip.lands && holder) holder.bump();
        trip.lands = false;
      } else if (holder) carry(trip, to, toTurn, way > 0 ? 3 : 2.2, position, quaternion);
      else tumble(trip, to, toTurn, position, quaternion);
      doll.head.visible = doll.root.visible;
      if (!flying && onto) seated.add(onto);
    }
    for (const [name, doll] of this.dolls) doll.open(this.heads.get(name)!.gone < RISES || Boolean(scene.heads[name] && "ground" in scene.heads[name]), !seated.has(name));
  }

  private dress(scene: Tableau, dt: number, cut: boolean) {
    for (const [name, thing] of this.things) {
      const at = scene.props[name];
      if (at) {
        if (thing.size < 0.02) thing.root.position.set(at[0], 0, at[1]);
        thing.root.position.x = damp(thing.root.position.x, at[0], 3, dt);
        thing.root.position.z = damp(thing.root.position.z, at[1], 3, dt);
      }
      thing.size = cut ? (at ? 1 : 0) : damp(thing.size, at ? 1 : 0, 3.4, dt);
      thing.root.visible = thing.size > 0.02 && this.known.has(name);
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

  private backlight = 2.4;

  private shine(scene: Tableau, dt: number, cut: boolean) {
    const { time, moment } = this, king = this.doll("king").root.position;
    this.light = damp(this.light, scene.light, 3, dt);
    this.dawn = damp(this.dawn, scene.dawn, 0.7, dt);
    let burning = 0;
    this.torches.forEach((torch, i) => {
      const [x, z] = (this.atHome ? HOME_TORCHES : TORCHES[scene.place])[i], walks = scene.place === "path";
      torch.root.position.set(x + (walks ? king.x : 0), walks ? 0.25 + Math.sin(time * 1.3 + i * 2) * 0.08 : 0, z + (walks ? king.z : 0));
      const held = this.atHome && i === CARRIED;
      if (held) {
        const on = this.home.walker !== null && this.known.has("king");
        if (on) this.doll("king").pole(torch.root.position);
        torch.root.visible = on;
        this.carried.x = torch.root.position.x;
        this.carried.y = torch.root.position.y + 2.3;
        this.carried.power = torch.power;
      } else torch.root.visible = true;
      const wanted = held && !torch.root.visible ? 0 : i < moment.torches ? (moment.stirred ? 0.45 + Math.sin(time * 34 + i) * 0.16 : 1) : 0;
      torch.power = damp(torch.power, wanted, cut ? 999 : wanted ? 9 : 5, dt);
      const flicker = 0.86 + Math.sin(time * 11 + i * 5) * 0.06 + Math.sin(time * 17.3 + i * 9) * 0.08;
      torch.light.intensity = 17 * torch.power * flicker * (0.35 + 0.65 * this.light) * (1 - this.dawn * 0.6);
      this.flames.set(i, torch.root.position.x, torch.root.position.y + 2.17, torch.root.position.z, 0.82, torch.power * flicker);
      burning += torch.power / 3;
    });
    this.pools.clear();
    this.torches.forEach(({ root, power }) => this.pools.light(root.position.x, root.position.z, 1.5, power * 0.3 * (1 - this.dawn * 0.8)));
    const near = scene.place === "clearing" ? 1 : 0;
    for (let i = 0; i < LAMPS; i++) {
      const [x, z] = this.lamp(i);
      this.flames.set(3 + i, x, 0.09, z, 0.2, near * (0.8 + Math.sin(time * 9 + i * 3) * 0.12) * (0.35 + 0.65 * burning));
      this.pools.light(x, z, 0.62, near * 0.5 * (0.85 + Math.sin(time * 9 + i * 3) * 0.15) * (0.35 + 0.65 * burning) * (1 - this.dawn * 0.8));
    }
    FIRES.forEach(([x, z], i) => {
      for (let k = 0; k < 3; k++) this.flames.set(3 + LAMPS + i * 3 + k, x + (k - 1) * 0.35, 0.35, z + (k % 2) * 0.2, 1.3 + (k === 1 ? 0.7 : 0), 0.75 * (1 - this.dawn * 0.5));
      this.pools.light(x, z, 4.6, (0.85 + Math.sin(time * 7 + i * 2.6) * 0.07 + Math.sin(time * 12.1 + i) * 0.05) * (1 - this.dawn * 0.85));
    });
    this.ground();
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
    // It stays where it is while the camera cuts, so a shadow never changes sides.
    const under = scene.place === "path" ? king : AIM[scene.place];
    this.key.position.set(...fireAt(scene.place, [king.x, king.y, king.z]));
    this.key.target.position.set(under.x, 0.8, under.z);
    this.key.color.set("#ffc182");
    this.key.angle = 0.78;
    this.key.decay = 1.4;
    this.key.intensity = (26 + 96 * burning) * this.light * (0.95 + Math.sin(time * 9) * 0.035) * (moment.stirred ? 0.62 : 1);
    this.moon.position.set(...moonlightAt(MOONS[scene.place], [this.look.x, 0, this.look.z]));
    this.moon.target.position.set(this.look.x, 0.6, this.look.z);
    this.moon.color.set("#86b4cc").lerp(new Color("#ffb070"), this.dawn);
    this.backlight = damp(this.backlight, moment.line === null ? 5 : 2.4, cut ? 999 : 2, dt);
    this.moon.intensity = this.backlight + this.dawn * 3;
    this.hemi.intensity = 0.7 + this.dawn * 1.3;
    this.hemi.color.set("#3e6878").lerp(new Color("#ffc59a"), this.dawn);
    this.sky.position.set(this.eye.x, 0, this.eye.z);
    if (cut) {
      this.sky.material.uniforms.moon.value.set(...MOONS[scene.place]).normalize();
      this.sky.material.uniforms.rim.value = RIM[scene.place];
      this.sky.material.uniforms.flash.value = 0;
    }
    if (this.atHome) this.lightHome();
    // The night is indigo and wine. The tales get half of it, so faces and clothes keep their own colours.
    const rich = this.atHome ? 1 - 0.75 * this.home.mood.cold.at : 0.5 * (1 - this.dawn);
    this.sky.material.uniforms.rich.value = this.grade.uniforms.rich.value = rich;
    this.moon.color.lerp(VIOLET, rich * 0.4);
    this.sky.material.uniforms.dawn.value = this.dawn;
    this.sky.material.uniforms.time.value = time;
    const fog = this.scene.fog as FogExp2;
    fog.color.copy(NIGHT).lerp(DUSK, rich * 0.8).lerp(MORNING, this.dawn);
    fog.density = 0.043 - this.dawn * 0.02;
    this.drawn.value = cut ? 0 : damp(this.drawn.value, near, 0.9, dt);
    this.grade.uniforms.time.value = time;
    this.grade.uniforms.fade.value = this.fade;
    this.grade.uniforms.dawn.value = this.dawn;
  }

  /** The dark where somebody touches the ground. Without it, everyone seems to float. */
  private ground() {
    for (const { root, size, now } of this.dolls.values()) {
      if (!root.visible) continue;
      const lying = now.flat, wide = (0.42 + lying * 0.1) * size, back = lying * 0.55 * size, turn = root.rotation.y;
      this.pools.shade(root.position.x - Math.sin(turn) * back, root.position.z - Math.cos(turn) * back, wide, wide + lying * 0.6 * size, turn, 0.62);
    }
    this.pools.done();
  }

  /** Low fire from one side, a hard cold moon from behind, and the rest left dark. */
  private lightHome() {
    const { mood, lightning } = this.home, cold = mood.cold.at, fire = mood.fire.at, eyes = Math.min(1, Math.max(0, mood.eyes.at));
    this.key.position.set(BRANCH.x + 1.9, 1.35, 0.55);
    this.key.target.position.set(BRANCH.x, 2.1, -0.4);
    this.key.color.set("#ffb47c").lerp(ICE, cold);
    this.key.decay = 2;
    this.key.angle = 0.75;
    this.key.intensity = 26 * fire * (0.12 + 0.88 * eyes) * (0.95 + Math.sin(this.time * 9) * 0.05);
    this.moon.position.set(...moonlightAt([HOME_MOON.x, HOME_MOON.y, HOME_MOON.z], [BRANCH.x, 0, -0.4]));
    this.moon.target.position.set(BRANCH.x, 1.6, -0.4);
    this.moon.color.lerp(ICE, cold);
    this.moon.intensity = 5 + lightning * 16;
    this.hemi.intensity = 0.26 + cold * 0.15 + lightning * 3;
    this.torches.forEach(({ light }, i) => { light.intensity *= i === CARRIED ? 1.5 : 0.4 * mood.torches.at; });
    this.flash.position.set(BRANCH.x + 0.1, 0.55, 0.7); // the rangoli lights him from below
    this.flash.intensity = Math.max(0, mood.rangoli.at) * 2.2;
    this.sky.material.uniforms.moon.value.copy(HOME_MOON);
    this.sky.material.uniforms.rim.value = HOME_RIM;
    this.sky.material.uniforms.flash.value = lightning;
  }

  /** On the home screen the camera is already on its springs, so it only has to be put there. */
  private filmHome() {
    const { camera, size, home } = this;
    this.eye.set(home.eye[0].at, Math.max(0.22, home.eye[1].at), home.eye[2].at);
    this.look.set(home.look[0].at, home.look[1].at, home.look[2].at);
    camera.position.copy(this.eye);
    // The tale's camera sets off from here.
    for (let i = 0; i < 3; i++) {
      this.lookSprings[i].set(this.look.getComponent(i));
      this.eyeSprings[i].set(this.eye.getComponent(i));
    }
    this.kingWas.copy(this.doll("king").root.position);
    camera.lookAt(this.look);
    camera.rotateZ(home.roll.at);
    this.lens.focus = Math.max(this.eye.distanceTo(this.look), (this.eye.z - WORD_Z) / 1.35);
    this.shift.set(0.5 - home.at[0].at, 0.5 - home.at[1].at);
    camera.setViewOffset(size.x, size.y, this.shift.x * size.x, this.shift.y * size.y, size.x, size.y);
    camera.updateMatrixWorld();
  }

  /** The camera has weight, so it starts and stops gently. */
  private lookSprings = [new Spring(), new Spring(), new Spring()];
  private eyeSprings = [new Spring(), new Spring(), new Spring()];
  private pull = new Pull();
  private kingWas = new Vector3();

  private film(shot: Shot, dt: number, cut: boolean) {
    if (this.atHome) return this.filmHome();
    const { camera, size } = this, king = this.doll("king");
    const look = this.to.set(shot.look[0], shot.look[1], shot.look[2]);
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
    const jump = swing > 0.95, part = jump ? 1 : 1 - Math.exp(-(shot.follow ? 4.5 : 2.4) * dt), pull = this.pull.set(shot.follow ? 4.4 : 3.3, 1, dt);
    // It keeps up with the King as if it walked beside him, even when the path starts again.
    const along = this.kingWas.subVectors(king.root.position, this.kingWas);
    for (let i = 0; i < 6; i++) {
      const axis = i % 3, looks = i < 3, spring = (looks ? this.lookSprings : this.eyeSprings)[axis], goal = (looks ? look : eye).getComponent(axis);
      if (jump) spring.set(goal);
      else {
        if (shot.follow) spring.at += along.getComponent(axis);
        pull.move(spring, goal);
      }
      (looks ? this.look : this.eye).setComponent(axis, spring.at);
    }
    this.kingWas.copy(king.root.position);
    camera.position.copy(this.eye);
    // As if somebody held it, breathing.
    if (!this.picture.calm) {
      const { time } = this, hand = far * 0.0035;
      camera.position.x += drift(time * 0.8, 1) * hand;
      camera.position.y += drift(time * 0.9, 2) * hand;
    }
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
