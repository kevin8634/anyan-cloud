// ========== 径向模糊（11-25 钟鸣战斗特写 A：完美翻滚子弹时间；?off=bellslow 关） ==========
// 轻量全屏 pass：12 次采样沿「像素 → 中心」方向取样，中心一圈保持清晰。强度 0 时不参与渲染（composer 里 enabled=false，直画屏幕的档位不走离屏）。
// 两种用法：
//   1) RadialBlurPass：插在后期链（gfx.ts Pipeline 的 composer）OutputPass 之前，线性 HDR 空间里做；
//   2) RadialBlurDirect：低画质 / 中档不走 composer 时，只在强度 > 0 的那几帧把场景画进离屏目标，再用带色调映射 + sRGB 输出的全屏片画到屏幕。
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const frag = (toScreen: boolean) => `uniform sampler2D tDiffuse; uniform vec2 center; uniform float strength; uniform float aspect; varying vec2 vUv;
void main(){
  vec2 d = vUv - center;
  vec4 base = texture2D(tDiffuse, vUv);
  vec4 acc = base; float ws = 1.0;
  for (int i = 1; i < 12; i++) { float t = float(i) / 11.0; float w = 1.0 - 0.65 * t; acc += texture2D(tDiffuse, vUv - d * strength * t) * w; ws += w; }
  float m = smoothstep(0.04, 0.32, length(d * vec2(aspect, 1.0)) / max(aspect, 1.0));
  gl_FragColor = mix(base, acc / ws, m);
  ${toScreen ? '#include <tonemapping_fragment>\n  #include <colorspace_fragment>' : ''}
}`;
function mat(toScreen: boolean) {
  return new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, center: { value: new THREE.Vector2(0.5, 0.5) }, strength: { value: 0 }, aspect: { value: 1 } },
    vertexShader: VERT, fragmentShader: frag(toScreen), depthTest: false, depthWrite: false, toneMapped: toScreen });
}

/** 后期链里的径向模糊（线性空间；OutputPass 之前） */
export class RadialBlurPass extends Pass {
  readonly mat = mat(false);
  private quad = new FullScreenQuad(this.mat);
  constructor() { super(); this.enabled = false; }
  set(strength: number, cx: number, cy: number, aspect: number) {
    const u = this.mat.uniforms; u.strength.value = strength; u.center.value.set(cx, cy); u.aspect.value = aspect;
    this.enabled = strength > 1e-3;
  }
  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.mat.dispose(); this.quad.dispose(); }
}

/** 不走后期链的档位：强度 > 0 时把 draw() 画进离屏目标，再模糊 + 色调映射 + sRGB 输出到屏幕 */
export class RadialBlurDirect {
  readonly mat = mat(true);
  private quad = new FullScreenQuad(this.mat);
  private rt: THREE.WebGLRenderTarget | null = null;
  private size = new THREE.Vector2();
  strength = 0; cx = 0.5; cy = 0.5; aspect = 1;
  get active() { return this.strength > 1e-3; }
  render(renderer: THREE.WebGLRenderer, draw: () => void) {
    renderer.getDrawingBufferSize(this.size);
    const w = Math.max(1, this.size.x), h = Math.max(1, this.size.y);
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true });
    else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt); renderer.clear(); draw();
    const u = this.mat.uniforms; u.tDiffuse.value = this.rt.texture; u.strength.value = this.strength; u.center.value.set(this.cx, this.cy); u.aspect.value = this.aspect;
    renderer.setRenderTarget(prev); this.quad.render(renderer);
  }
  /** 用完释放离屏目标（特写结束后不占显存） */
  release() { this.rt?.dispose(); this.rt = null; }
}
