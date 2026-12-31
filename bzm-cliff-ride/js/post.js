// v3 후처리: RenderPass → UnrealBloom(저해상도) → 컬러그레이딩·비네트·그레인·방사블러(ShaderPass, 화면 출력)
// 렌더 타깃을 sRGB로 태그해 기존 셰이더 색감(표시값 기준)을 그대로 유지한다. 실패 시 직접 렌더로 폴백.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uNight: { value: 0 }, uBoost: { value: 0 }, uTime: { value: 0 }, uAsp: { value: 1 }, uGrain: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uNight, uBoost, uTime, uAsp, uGrain; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec2 uv = vUv, c = uv - 0.5;
      float r2 = dot(c * vec2(uAsp, 1.0), c * vec2(uAsp, 1.0));
      vec3 col;
      float bl = uBoost * 0.04;
      if (bl > 0.003) {
        col = vec3(0.0);
        for (int i = 0; i < 6; i++) { float k = float(i) / 5.0; col += texture2D(tDiffuse, 0.5 + c * (1.0 - bl * k * (0.35 + r2 * 2.6))).rgb; }
        col /= 6.0;
        col.r = mix(col.r, texture2D(tDiffuse, 0.5 + c * (1.0 + bl * 0.30 * r2 * 4.0)).r, 0.6);
        col.b = mix(col.b, texture2D(tDiffuse, 0.5 + c * (1.0 - bl * 0.30 * r2 * 4.0)).b, 0.6);
      } else col = texture2D(tDiffuse, uv).rgb;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      // 컬러 그레이딩: 주간=따뜻한 하이라이트+틸 섀도 / 야간=딥네이비 섀도+앰버 하이라이트
      vec3 sh = mix(vec3(0.93, 1.0, 1.05), vec3(0.84, 0.90, 1.12), uNight);
      vec3 hi = mix(vec3(1.06, 1.0, 0.93), vec3(1.10, 1.0, 0.88), uNight);
      col *= mix(sh, hi, smoothstep(0.12, 0.78, lum));
      col = mix(col, aces(col * 1.25), 0.24);
      col = (col - 0.5) * mix(1.02, 1.07, uNight) + 0.5;
      col = mix(vec3(lum), col, mix(1.08, 1.14, uNight));
      col *= 1.0 - smoothstep(0.22, 0.95, r2 * 1.55) * mix(0.26, 0.46, uNight);
      float gn = fract(sin(dot(uv * vec2(uAsp * 913.0, 911.0) + fract(uTime) * 37.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (gn - 0.5) * 0.028 * uGrain;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export function createPost(renderer, scene, camera, w, h, pr, samples = 0) {
  const rt = new THREE.WebGLRenderTarget(Math.max(2, w * pr | 0), Math.max(2, h * pr | 0), { type: THREE.HalfFloatType, samples, depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  const renderPass = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(w * pr * 0.5, h * pr * 0.5), 0.3, 0.55, 0.9);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(grade);
  const post = {
    enabled: true, composer, bloom, grade,
    setSize(W, H, PR) { composer.setPixelRatio(PR); composer.setSize(W, H); bloom.resolution.set(W * PR * 0.5, H * PR * 0.5); grade.uniforms.uAsp.value = W / H; },
    setTheme(n) { // 0 낮 ~ 1 밤
      bloom.strength = 0.26 + 0.52 * n; bloom.threshold = 0.93 - 0.20 * n; bloom.radius = 0.55 + 0.15 * n;
      grade.uniforms.uNight.value = n;
    },
    render(dt, boost, time) { grade.uniforms.uBoost.value = boost; grade.uniforms.uTime.value = time; composer.render(dt); },
  };
  grade.uniforms.uAsp.value = w / h;
  post.setTheme(0);
  return post;
}
