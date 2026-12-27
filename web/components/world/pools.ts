import { CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial } from "three";

/**
 * Soft round patches on the ground, drawn in one go: firelight under every flame, and the dark under every foot. Real
 * lights for thirty small fires would be far too slow.
 */
export class Pools {
  readonly mesh: InstancedMesh;
  private tone: InstancedBufferAttribute;
  private matrix = new Matrix4();
  private used = 0;

  constructor(private most: number) {
    const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.tone = new InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(DynamicDrawUsage);
    plane.setAttribute("tone", this.tone);
    this.mesh = new InstancedMesh(plane, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec2 tone; varying vec2 vAt, vTone; varying float vFar;
        void main(){ vAt = position.xz; vTone = tone; vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 vAt, vTone; varying float vFar;
        void main(){ float r = length(vAt); if (r > 1.) discard; float soft = (1.-r)*(1.-r), haze = exp(-vFar*vFar*.0018);
          gl_FragColor = vec4(vec3(1.,.36,.09)*soft*soft*vTone.x*haze, (1.-smoothstep(.15,1.,r))*vTone.y); }`,
    }), most);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2; // over the rangoli
  }

  /** Starts a new picture. */
  clear() {
    this.used = 0;
  }
  light(x: number, z: number, size: number, power: number) {
    this.put(x, z, size, size, 0, power, 0);
  }
  /** `long` stretches it for somebody who is lying down, along `turn`. */
  shade(x: number, z: number, wide: number, long: number, turn: number, dark: number) {
    this.put(x, z, wide, long, turn, 0, dark);
  }
  private put(x: number, z: number, wide: number, long: number, turn: number, light: number, dark: number) {
    if (this.used >= this.most || light + dark < 0.01) return;
    this.mesh.setMatrixAt(this.used, this.matrix.makeRotationY(turn).scale({ x: wide, y: 1, z: long } as never).setPosition(x, 0.034, z));
    this.tone.setXY(this.used++, light, dark);
  }
  /** Sends it to the graphics chip. */
  done() {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = this.tone.needsUpdate = true;
  }
}
