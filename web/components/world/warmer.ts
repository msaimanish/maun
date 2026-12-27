import { BackSide, DoubleSide, DepthTexture, FrontSide, HalfFloatType, Mesh, MeshDepthMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderTarget, type Light, type LightShadow, type Material, type WebGLRenderer } from "three";

const SPARE = 2; // a layer that nothing else uses
/** Lets the page draw and answer before the next piece of work. */
export const rest = (ms = 0) => new Promise<void>(done => setTimeout(done, ms));

/**
 * Gets things ready to be drawn before anybody sees them. A graphics card needs a small program for every kind of surface,
 * and a new visitor's browser may take a third of a second to make each one. Asked early, it makes them in the background.
 * Asked at the moment of drawing, the whole page freezes until it's done.
 */
export class Warmer {
  private camera = new PerspectiveCamera();
  private target = new WebGLRenderTarget(8, 8, { type: HalfFloatType, samples: 2, depthTexture: new DepthTexture(8, 8) }); // the same kind as the real picture
  private shadows = new Map<string, MeshDepthMaterial>();

  constructor(private renderer: WebGLRenderer, private scene: Scene, private lights: (Light & { shadow?: LightShadow })[]) {
    this.camera.layers.set(SPARE);
    for (const light of lights) light.layers.enable(SPARE);
  }

  /** Asks for the programs that these and their shadows need. It returns at once. */
  prepare(things: Object3D) {
    const { renderer, scene, camera, target } = this, all: [Mesh, Mesh["material"]][] = [];
    camera.layers.enable(0);
    renderer.setRenderTarget(target);
    renderer.compile(things, camera, scene);
    things.traverse(o => {
      if ("material" in o) all.push([o as Mesh, (o as Mesh).material]);
    });
    const none = undefined as unknown as Material;
    for (const [o, material] of all) o.material = o.castShadow ? this.shadowOf([material].flat()[0]) : none;
    const { fog } = scene;
    scene.fog = null; // there is none in a shadow
    renderer.compile(things, camera, scene);
    scene.fog = fog;
    for (const [o, material] of all) o.material = material;
    renderer.setRenderTarget(null);
    camera.layers.set(SPARE);
  }

  /** What three.js will use to draw the shadow of this material. */
  private shadowOf({ side, map, alphaTest }: Material & { map?: MeshDepthMaterial["map"] }) {
    const key = `${side} ${Boolean(map)} ${alphaTest}`;
    let made = this.shadows.get(key);
    if (!made) this.shadows.set(key, (made = new MeshDepthMaterial({ side: side === DoubleSide ? DoubleSide : side === FrontSide ? BackSide : FrontSide, map, alphaTest })));
    return made;
  }

  /** The camera effects, which are drawn over the whole screen. */
  effects(materials: Material[], last: Material) {
    const screen = new Mesh(new PlaneGeometry().deleteAttribute("normal")), alone = new Scene().add(screen);
    for (const material of [...materials, last]) {
      screen.material = material;
      this.renderer.setRenderTarget(material === last ? null : this.target);
      this.renderer.compile(alone, this.camera);
    }
    this.renderer.setRenderTarget(null);
    screen.geometry.dispose();
  }

  /** Waits for everything asked for so far. */
  async ready(done: (share: number) => void, unwanted: () => boolean) {
    const programs = [...(this.renderer.info.programs ?? [])] as unknown as { isReady(): boolean }[];
    for (let ready = 0; ready < programs.length && !unwanted(); ) {
      await rest(30);
      ready = programs.filter(p => p.isReady()).length;
      done(ready / programs.length);
    }
  }

  /** Everything here that can be drawn. */
  static drawable(things: Object3D): Object3D[] {
    const all: Object3D[] = [];
    things.traverse(o => { if ("material" in o) all.push(o); });
    return all;
  }

  /** Draws these once where nobody sees it, so their shapes and pictures reach the graphics card. */
  draw(things: Object3D[]) {
    const { renderer, scene, lights } = this, changed: [Object3D, visible: boolean, culled: boolean][] = [];
    for (const thing of things) {
      for (let o: Object3D | null = thing; o; o = o.parent) {
        changed.push([o, o.visible, o.frustumCulled]);
        o.visible = true;
        o.frustumCulled = false;
      }
      thing.layers.enable(SPARE);
    }
    for (const light of lights) if (light.castShadow && light.shadow) light.shadow.needsUpdate = true;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    for (const thing of things) thing.layers.disable(SPARE);
    for (const [o, visible, culled] of changed.reverse()) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
  }

  dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    for (const m of this.shadows.values()) m.dispose();
  }
}
