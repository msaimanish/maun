import { Matrix4, PerspectiveCamera, ShaderMaterial, Vector2, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

/** What a real camera and real air do: corners where things touch are darker, and what's far behind the actors is out of focus. */
export class Lens extends Pass {
  private quad: FullScreenQuad;
  private uniforms = {
    picture: { value: null as unknown }, depth: { value: null as unknown }, pixel: { value: new Vector2() }, focus: { value: 5 },
    back: { value: new Matrix4() }, scale: { value: 1 }, blur: { value: 1 },
  };

  constructor(private camera: PerspectiveCamera) {
    super();
    this.quad = new FullScreenQuad(new ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `uniform sampler2D picture, depth; uniform vec2 pixel; uniform float focus, scale, blur; uniform mat4 back; varying vec2 vUv;
        vec3 at(vec2 uv){ vec4 p = back * vec4(vec3(uv, texture2D(depth, uv).r)*2.-1., 1.); return p.xyz/p.w; }
        float soft(float z){ return clamp((z - focus*1.22)/(focus*1.9), 0., 1.); }
        void main(){
          vec3 c = texture2D(picture, vUv).rgb, p = at(vUv); float z = -p.z;
          float grain = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2832;
          float s = soft(z)*blur;
          if (s > .04) {
            vec3 sum = c; float all = 1.;
            for (int i = 1; i < 19; i++) {
              float r = sqrt(float(i)/18.), a = float(i)*2.39996 + grain*.12; vec2 q = vUv + vec2(cos(a),sin(a))*r*s*pixel*scale*.0052;
              float w = smoothstep(.0,.25, soft(-at(q).z)); vec3 t = texture2D(picture, q).rgb; sum += min(t, vec3(6.))*w; all += w; }
            c = sum/all;
          }
          if (z < 26.) {
            vec3 n = normalize(cross(dFdx(p), dFdy(p))); float dark = 0., wide = .3;
            for (int i = 0; i < 12; i++) {
              float r = (float(i)+.6)/12., a = float(i)*2.39996 + grain; vec3 d = at(vUv + vec2(cos(a)*pixel.x, sin(a)*pixel.y)*r*wide*scale*1.7/z) - p; float l = length(d)+1e-4;
              dark += max(0., dot(d/l, n) - .14) * smoothstep(wide*1.8, wide*.3, l); }
            c *= 1. - clamp(dark/12.*1.9, 0., .78) * smoothstep(26., 12., z);
          }
          gl_FragColor = vec4(c, 1.); }`,
    }));
  }

  render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget) {
    const { uniforms, camera } = this;
    uniforms.picture.value = read.texture;
    uniforms.depth.value = read.depthTexture;
    uniforms.pixel.value.set(1 / read.width, 1 / read.height);
    uniforms.scale.value = read.height;
    uniforms.back.value.copy(camera.projectionMatrixInverse);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  /** How far away the actors are. */
  set focus(metres: number) {
    this.uniforms.focus.value = metres;
  }

  dispose() {
    this.quad.material.dispose();
    this.quad.dispose();
  }
}
