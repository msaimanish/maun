import { DepthTexture, HalfFloatType, Matrix4, PerspectiveCamera, ShaderMaterial, Vector2, WebGLRenderTarget, type Scene, type WebGLRenderer } from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

/**
 * Takes the picture, then does what a real camera and real air do: corners where things touch are darker, and what's far
 * behind the actors is out of focus. Only this first picture has smoothed edges. Smoothing the later effects as well
 * would look the same and take twice as long.
 */
export class Lens extends Pass {
  private quad: FullScreenQuad;
  private shot = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2, depthTexture: new DepthTexture(4, 4) });
  private uniforms = {
    picture: { value: null as unknown }, depth: { value: null as unknown }, pixel: { value: new Vector2() }, focus: { value: 5 },
    back: { value: new Matrix4() }, scale: { value: 1 }, blur: { value: 1 }, fine: { value: true },
  };

  constructor(private scene: Scene, private camera: PerspectiveCamera) {
    super();
    this.quad = new FullScreenQuad(new ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D picture, depth; uniform vec2 pixel; uniform float focus, scale, blur; uniform bool fine; uniform mat4 back; varying vec2 vUv;
        vec3 at(vec2 uv){ vec4 p = back * vec4(vec3(uv, texture2D(depth, uv).r)*2.-1., 1.); return p.xyz/p.w; }
        float soft(float z){ return clamp((z - focus*1.22)/(focus*1.9), 0., 1.); }
        void main(){
          if (!fine) { gl_FragColor = vec4(texture2D(picture, vUv).rgb, 1.); return; }
          vec3 c = texture2D(picture, vUv).rgb, p = at(vUv); float z = -p.z;
          float grain = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2832;
          float s = soft(z)*blur;
          if (s > .04) {
            vec3 sum = c; float all = 1.;
            for (int i = 1; i < 13; i++) {
              float r = sqrt(float(i)/12.), a = float(i)*2.39996 + grain*.12; vec2 q = vUv + vec2(cos(a),sin(a))*r*s*pixel*scale*.0052;
              float w = smoothstep(.0,.25, soft(-at(q).z)); vec3 t = texture2D(picture, q).rgb; sum += min(t, vec3(6.))*w; all += w; }
            c = sum/all;
          }
          if (z < 26. && s < .7) {
            vec3 n = normalize(cross(dFdx(p), dFdy(p))); float dark = 0., wide = .3;
            for (int i = 0; i < 8; i++) {
              float r = (float(i)+.6)/8., a = float(i)*2.39996 + grain; vec3 d = at(vUv + vec2(cos(a)*pixel.x, sin(a)*pixel.y)*r*wide*scale*1.7/z) - p; float l = length(d)+1e-4;
              dark += max(0., dot(d/l, n) - .14) * smoothstep(wide*1.8, wide*.3, l); }
            c *= 1. - clamp(dark/8.*1.9, 0., .78) * smoothstep(26., 12., z) * smoothstep(.7, .4, s);
          }
          gl_FragColor = vec4(c, 1.); }`,
    }));
  }

  setSize(width: number, height: number) {
    this.shot.setSize(width, height);
  }

  render(renderer: WebGLRenderer, write: WebGLRenderTarget) {
    const { uniforms, camera, shot } = this;
    renderer.setRenderTarget(shot);
    renderer.clear();
    renderer.render(this.scene, camera);
    uniforms.picture.value = shot.texture;
    uniforms.depth.value = shot.depthTexture;
    uniforms.pixel.value.set(1 / shot.width, 1 / shot.height);
    uniforms.scale.value = shot.height;
    uniforms.back.value.copy(camera.projectionMatrixInverse);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  /** Has the browser prepare every material before it is needed, without freezing the page meanwhile. */
  async prepare(renderer: WebGLRenderer) {
    renderer.setRenderTarget(this.shot); // a material is prepared for where it will be drawn
    const done = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(null);
    await done;
  }

  /** Off for slow computers, which then only get the picture. */
  set fine(on: boolean) {
    this.uniforms.fine.value = on;
  }
  get fine() {
    return this.uniforms.fine.value;
  }

  /** How far away the actors are. */
  set focus(metres: number) {
    this.uniforms.focus.value = metres;
  }

  dispose() {
    this.shot.depthTexture?.dispose();
    this.shot.dispose();
    this.quad.material.dispose();
    this.quad.dispose();
  }
}
