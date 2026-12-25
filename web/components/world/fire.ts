import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Points,
  ShaderMaterial, Vector3,
} from "three";

const NOISE = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+3.)*.3 + noise(p*4.3+7.)*.15; }`;

/** Every flame in the scene, drawn in one go. Each always faces the player. */
export class Flames {
  readonly mesh: InstancedMesh;
  private power: InstancedBufferAttribute;
  private material: ShaderMaterial;
  private matrix = new Matrix4();
  private scale = new Vector3();

  constructor(private count: number) {
    const plane = new PlaneGeometry(1, 1).translate(0, 0.42, 0);
    const seeds = new Float32Array(count).map((_, i) => i * 7.31);
    this.power = new InstancedBufferAttribute(new Float32Array(count).fill(1), 1).setUsage(DynamicDrawUsage);
    plane.setAttribute("seed", new InstancedBufferAttribute(seeds, 1));
    plane.setAttribute("power", this.power);
    this.material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time: { value: 0 } },
      vertexShader: `attribute float seed, power; varying vec2 vUv; varying float vSeed, vPower;
        void main(){ vUv = uv; vSeed = seed; vPower = power;
          vec4 c = viewMatrix * modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
          c.xy += position.xy * length(instanceMatrix[1].xyz) * vec2(1., .35 + .65*power);
          gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform float time; varying vec2 vUv; varying float vSeed, vPower; ${NOISE}
        void main(){
          vec2 p = vec2(vUv.x*2.-1., vUv.y); float t = time*1.5 + vSeed;
          float n = fbm(vec2(p.x*2.2 + vSeed, p.y*2.6 - t*1.7));
          p.x += (n-.5)*.75*p.y + sin(t*2.3)*.06*p.y;
          float wide = .36 * pow(1.-p.y, .62) * smoothstep(-.04,.2,p.y) + .015;
          float body = 1. - smoothstep(.35, 1., abs(p.x)/wide);
          body *= 1. - smoothstep(.5, .96, p.y + n*.38);
          float core = body * (1.-smoothstep(.0,.62,p.y)) * (1.-smoothstep(.0,.75,abs(p.x)/wide));
          vec3 col = mix(vec3(1.5,.22,.03), vec3(2.6,1.15,.2), smoothstep(.15,.8,body)) + vec3(1.7,1.45,.8)*core;
          float base = exp(-9.*length((vUv-vec2(.5,.16))*vec2(1.5,1.)))*.22;
          gl_FragColor = vec4((col*body + vec3(1.,.35,.06)*base)*vPower, 1.); }`,
    });
    this.mesh = new InstancedMesh(plane, this.material, count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  set(i: number, x: number, y: number, z: number, size: number, power: number) {
    if (i >= this.count) return;
    this.mesh.setMatrixAt(i, this.matrix.makeScale(size, size, size).setPosition(this.scale.set(x, y, z)));
    this.power.setX(i, power);
    this.mesh.instanceMatrix.needsUpdate = this.power.needsUpdate = true;
  }

  update(time: number) {
    this.material.uniforms.time.value = time;
  }
}

/** Sparks that rise and drift around a point. The graphics card does all the work. */
export class Embers {
  readonly points: Points;
  private material: ShaderMaterial;

  constructor(count: number, area: [number, number, number], private colour = [2.4, 0.8, 0.15], size = 26) {
    const geometry = new BufferGeometry(), seeds = new Float32Array(count * 3).map(() => Math.random());
    geometry.setAttribute("position", new BufferAttribute(seeds, 3));
    this.material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, area: { value: new Vector3(...area) }, power: { value: 1 }, colour: { value: new Vector3(...this.colour) }, size: { value: size } },
      vertexShader: `uniform float time, size; uniform vec3 area; varying float vLife;
        void main(){ float life = fract(position.y + time*(.05+.06*position.x)); vLife = sin(life*3.1416) * (.45+.55*sin(time*(3.+6.*position.z)+position.x*40.));
          vec3 p = vec3((position.x-.5)*area.x + sin(time*.7+position.z*30.)*.35, life*area.y, (position.z-.5)*area.z + cos(time*.5+position.x*30.)*.35);
          vec4 c = modelViewMatrix * vec4(p,1.); gl_PointSize = size * (.4+position.z) / -c.z; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform vec3 colour; uniform float power; varying float vLife;
        void main(){ float d = 1.-smoothstep(0.,.5,length(gl_PointCoord-.5)); gl_FragColor = vec4(colour*d*d*max(vLife,0.)*power,1.); }`,
    });
    this.points = new Points(geometry, this.material);
    this.points.frustumCulled = false;
  }

  update(time: number, power: number) {
    this.material.uniforms.time.value = time;
    this.material.uniforms.power.value = power;
    this.points.visible = power > 0.01;
  }
}
