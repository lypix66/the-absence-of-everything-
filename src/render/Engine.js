// Renderer + post-processing pipeline + adaptive quality.
import { WebGLRenderer, Scene, PerspectiveCamera, NoToneMapping, SRGBColorSpace, Vector2, Vector3, HalfFloatType, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { DualBloomPass } from './Bloom.js';
import { GodRaysPass, FinalShader, SoftClampShader } from './passes.js';
import { G } from './glsl.js';

export const QUALITY = {
  low:    { label: 'Basse',   pixelRatio: 0.7,  reflection: 0.3,  bloom: 0.5, particles: 0.45, rays: false },
  medium: { label: 'Moyenne', pixelRatio: 1.0,  reflection: 0.45, bloom: 0.5, particles: 0.75, rays: true },
  high:   { label: 'Haute',   pixelRatio: 1.5,  reflection: 0.6,  bloom: 1.0, particles: 1.0,  rays: true },
};

export class Engine {
  constructor(container, qualityKey = 'medium') {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(72, 1, 0.1, 9000);
    this.camera.rotation.order = 'YXZ';

    this.qualityKey = qualityKey;
    this.q = QUALITY[qualityKey];

    const rt = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.rays = new GodRaysPass(1, 1);
    this.bloom = new DualBloomPass({ strength: 0.85, radius: 0.7, threshold: 0.9 });
    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.rays);
    this.clamp = new ShaderPass(SoftClampShader);
    this.composer.addPass(this.clamp);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.final);

    this.fx = this.final.uniforms;
    this.lightWorld = new Vector3();
    this._v = new Vector3();
    this.raysStrength = 0.6;

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.resize();

    // adaptive quality bookkeeping
    this.frameTimes = [];
    this.autoChecked = false;
  }

  setQuality(key) {
    this.qualityKey = key;
    this.q = QUALITY[key];
    this.resize();
    this.onQualityChange?.(this.q);
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.q.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.scale = this.q.bloom * 0.5;
    this.bloom.setSize(w * pr, h * pr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.uRes.value.set(w * pr, h * pr);
    this.width = w; this.height = h; this.pr = pr;
    this.onSizeChange?.(w * pr, h * pr);
  }

  // Compile every shader for the target the scene is really drawn into (the composer's
  // half-float buffer, linear colour space) rather than the canvas: otherwise every
  // object first seen later (a waterfall behind the player) compiles mid-game and stutters.
  compile() {
    const R = this.renderer, prev = R.getRenderTarget();
    try {
      R.setRenderTarget(this.composer.readBuffer); R.compile(this.scene, this.camera);
    } finally { R.setRenderTarget(prev); }
  }

  render(dt) {
    // project the light source (Iris) for god rays
    const cam = this.camera;
    this._v.copy(cam.position).addScaledVector(G.uSunDir.value, 2000).project(cam);
    cam.getWorldDirection(G.uCamFwd.value);
    const facing = G.uCamFwd.value.dot(G.uSunDir.value);
    this.rays.rayMat.uniforms.uLight.value.set(this._v.x * 0.5 + 0.5, this._v.y * 0.5 + 0.5);
    const onScreen = Math.max(0, 1 - Math.max(Math.abs(this._v.x), Math.abs(this._v.y)) * 0.6);
    this.rays.intensity = this.raysStrength * Math.max(0, facing) ** 1.5 * onScreen;
    this.rays.enabled = this.q.rays && this.rays.intensity > 0.01;
    this.fx.uTime.value = G.uTime.value;
    this.composer.render(dt);

    // adaptive quality: after warm-up, measure ~4 s of frames once
    if (!this.autoChecked && G.uTime.value > 6) {
      this.frameTimes.push(dt);
      if (this.frameTimes.length > 240) {
        const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
        this.autoChecked = true;
        if (avg > 1 / 26 && this.qualityKey !== 'low') {
          this.setQuality(this.qualityKey === 'high' ? 'medium' : 'low');
          this.onAutoDowngrade?.(this.qualityKey);
        }
      }
    }
  }
}
