import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from "three";

/** Marigold petals that fall from the banyan and tumble on the wind. The graphics card does all the work. */
export class Petals {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(private count: number) {
    const plane = new PlaneGeometry(1, 1, 1, 2), shape = new InstancedBufferGeometry();
    Object.assign(shape, { index: plane.index, attributes: plane.attributes });
    shape.setAttribute("seed", new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1), 4));
    shape.instanceCount = count;
    this.mesh = new Mesh(shape, new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, wind: { value: 1 }, shown: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float time, wind; varying vec2 vUv; varying float vShade, vSeed, vLife;
        mat3 turn(vec3 a, float r){ float c = cos(r), s = sin(r); return mat3(a.x*a.x*(1.-c)+c, a.y*a.x*(1.-c)+a.z*s, a.z*a.x*(1.-c)-a.y*s, a.x*a.y*(1.-c)-a.z*s, a.y*a.y*(1.-c)+c, a.z*a.y*(1.-c)+a.x*s, a.x*a.z*(1.-c)+a.y*s, a.y*a.z*(1.-c)-a.x*s, a.z*a.z*(1.-c)+c); }
        void main(){ vUv = uv; vSeed = seed.w; float life = fract(seed.y + time*(.045+.035*seed.z)), t = time + seed.w*50.; vLife = smoothstep(0.,.08,life)*smoothstep(1.,.93,life);
          vec3 q = position; q.z += q.y*q.y*.5; q = turn(normalize(seed.xyz-.5), t*(1.1+seed.x*1.6))*q; vShade = .45 + .55*abs(q.z*1.6);
          vec3 p = vec3((seed.x-.5)*8.5 + sin(t*.9)*.3 - life*(1.4+wind*.5), 4.8*(1.-life), (seed.z-.62)*5.4 + cos(t*.7)*.25) + q*vec3(.05,.085,.05)*(.7+.6*seed.w);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform float shown; varying vec2 vUv; varying float vShade, vSeed, vLife;
        void main(){ vec2 p = vUv*2.-1.; float edge = length(p*vec2(1.+.45*p.y, 1.)); if (edge > .96) discard;
          vec3 c = mix(vec3(1.25,.3,.02), vec3(1.5,.72,.06), vSeed) * mix(.55, 1.1, vUv.y);
          gl_FragColor = vec4(c*vShade*.62, vLife*shown*smoothstep(.96,.84,edge)); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** Fewer of them, for slower devices. */
  thin(on: boolean) {
    this.mesh.geometry.instanceCount = on ? this.count >> 1 : this.count;
  }

  update(time: number, wind: number, shown: number) {
    Object.assign(this.mesh.material.uniforms.time, { value: time });
    Object.assign(this.mesh.material.uniforms.wind, { value: wind });
    Object.assign(this.mesh.material.uniforms.shown, { value: shown });
    this.mesh.visible = shown > 0.01;
  }
}
