// Sky, water (rivers, waterfalls), ruins and cosmic structures, plus the
// animation registry for living pieces (rotating rings, bobbing islands).
// Art rules: ruins keep the readable plan of the lost building (a colonnade on
// a grid) with decay rising away from the "entrance"; fallen drums lie next to
// the stumps they came from; cosmic structures orbit a glowing core in
// harmonised cyan/gold/magenta, never randomly coloured.
import { Mesh, Points, BufferGeometry, Float32BufferAttribute, ShaderMaterial, BackSide, AdditiveBlending, Color, Vector3, Group, Matrix4, SphereGeometry, Shape, ExtrudeGeometry } from 'three';
import { G, NOISE } from '../../render/glsl.js';
import { ribbon, box, cyl, lathe, torus, ico, mat, roughen, sphere, taperedTube } from '../core/geometry.js';
import { PALETTE } from '../core/MaterialLibrary.js';

export class EnvironmentGenerator {
  constructor(builder) { this.b = builder; this.animators = []; }

  sky({ radius = 900, zenith = 0x1a1440, horizon = 0xd88ab0, stars = 900, nebula = 0.6 } = {}) {
    const g = new Group(); g.name = 'sky';
    const m = new ShaderMaterial({
      uniforms: { ...G, uZenith: { value: new Color(zenith) }, uHorizon: { value: new Color(horizon) }, uNebula: { value: nebula } },
      side: BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 uZenith, uHorizon, uSunDir, uFogSun; uniform float uNebula, uTime; varying vec3 vDir; ${NOISE}
        void main(){ float h = clamp(vDir.y, -0.2, 1.0);
          vec3 c = mix(uHorizon, uZenith, pow(max(h, 0.0), 0.55));
          float sun = max(dot(vDir, uSunDir), 0.0);
          c += uFogSun * (pow(sun, 8.0) * 0.6 + pow(sun, 120.0) * 3.0);
          float n = fbm3o(vDir * 3.0 + vec3(0.0, 0.0, uTime * 0.005));
          c += mix(vec3(0.83, 0.23, 0.54), vec3(0.25, 0.88, 1.0), n) * smoothstep(0.45, 0.8, n) * uNebula * smoothstep(0.0, 0.5, h) * 0.5;
          gl_FragColor = vec4(c, 1.0); }`,
    });
    const dome = new Mesh(new SphereGeometry(radius, 32, 16), m); dome.frustumCulled = false; dome.renderOrder = -1; g.add(dome);
    if (stars) {
      const rng = this.b.rng.fork(1234), pos = new Float32Array(stars * 3), col = new Float32Array(stars * 3), c = new Color();
      for (let i = 0; i < stars; i++) {
        const u = rng.next(), v = rng.range(0.08, 1), th = u * Math.PI * 2, r = radius * 0.95, y = v, s = Math.sqrt(1 - y * y);
        pos.set([Math.cos(th) * s * r, y * r, Math.sin(th) * s * r], i * 3);
        c.set(rng.pick([0xffffff, PALETTE.cyan, PALETTE.pink, PALETTE.gold])).multiplyScalar(rng.range(0.6, 2)); col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new Float32BufferAttribute(col, 3));
      const sm = new ShaderMaterial({ uniforms: { uTime: G.uTime }, transparent: true, depthWrite: false, blending: AdditiveBlending,
        vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uTime; void main(){ vC = color * (0.75 + 0.25 * sin(uTime * 1.3 + position.x)); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = 2.2; gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.9999; }',
        fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.0, d), 1.0); }' });
      const p = new Points(geo, sm); p.frustumCulled = false; g.add(p);
    }
    this.b.tracker.track(g);
    // the sky follows the camera
    this.animators.push((dt, cam) => { if (cam) g.position.copy(cam.position); });
    return g;
  }

  river({ path, width = 6, y = 0, heightAt = null, banks = true, seed = 91 }, batch) {
    batch.add('water', ribbon(path, width, { y }), null, { uv: 'keep' });
    if (banks) {
      const rng = this.b.rng.fork(seed), centers = [];
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i], [bx, bz] = path[i + 1], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
        for (let d = 0; d < len; d += rng.range(5, 9)) { const s = rng.sign(), t = d / len; centers.push([ax + (bx - ax) * t + nx * s * (width / 2 + 0.6), az + (bz - az) * t + nz * s * (width / 2 + 0.6)]); }
      }
      this.b.terrain.rocks({ centers, size: 0.7, heightAt: heightAt ?? (() => y), seed }, batch);
    }
  }

  // waterfall: lip + curved falling sheet + pool + mist
  waterfall({ x, y, z, drop = 12, width = 3, ry = 0, seed = 93 }, batch) {
    const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new Vector3(0, y - drop * t * t * 0 - drop * t, 0.4 + Math.sin(t * Math.PI / 2) * 1.2 + t * 0.6)); }
    const pos = [], uv = [], idx = [];
    pts.forEach((p, i) => { for (const s of [-1, 1]) { pos.push(s * width / 2 * (1 + i * 0.03), p.y, p.z); uv.push(s < 0 ? 0 : 1, i / 10 * drop); } });
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const sheet = new BufferGeometry(); sheet.setAttribute('position', new Float32BufferAttribute(pos, 3)); sheet.setAttribute('uv', new Float32BufferAttribute(uv, 2)); sheet.setIndex(idx); sheet.computeVertexNormals();
    batch.add('waterfall', sheet, mat(x, 0, z, ry), { uv: 'keep' });
    const pool = cyl(width * 1.1, width * 1.1, 0.02, 20);
    batch.add('water', pool, mat(x, y - drop + 0.05, z + Math.cos(ry) * 2.2, ry), { uv: 'project', uvScale: 3 });
    this.b.terrain.rocks({ centers: [[x - width, z + 2.6], [x + width, z + 2.2]], size: 0.9, heightAt: () => y - drop, seed }, batch);
    // mist particles (additive, animated by shader)
    const n = 120, rng = this.b.rng.fork(seed), mp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) mp.set([x + rng.range(-width, width), y - drop + rng.range(0, 2.5), z + 2.2 + rng.range(-1.5, 1.5)], i * 3);
    const mg = new BufferGeometry(); mg.setAttribute('position', new Float32BufferAttribute(mp, 3));
    const mm = new ShaderMaterial({ uniforms: { uTime: G.uTime }, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'uniform float uTime; varying float vA; void main(){ vec3 p = position; p.y += mod(uTime * 0.6 + p.x * 3.1, 2.5); vA = 1.0 - mod(uTime * 0.6 + p.x * 3.1, 2.5) / 2.5; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = 90.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.7, 0.9, 1.0) * 0.35 * vA * smoothstep(0.5, 0.0, d), 1.0); }' });
    const mist = new Points(mg, mm); this.b.tracker.track(mist);
    return { mist };
  }

  // ruins: a colonnade grid + back wall with jagged tops, decay increasing away from the entrance
  ruins({ x, z, y = 0, w = 14, d = 9, ry = 0, decay = 0.5, seed = 101 }, batch) {
    const rng = this.b.rng.fork(seed), root = mat(x, y, z, ry);
    const add = (mk, geo, lx, ly, lz, lry = 0, color = 0xffffff, rx = 0, rz = 0) => batch.add(mk, geo, new Matrix4().multiplyMatrices(root, mat(lx, ly, lz, lry, rx, rz)), { color });
    add('stone', box(w + 1.2, 0.5, d + 1.2), 0, 0, 0, 0, PALETTE.stoneWarm);
    for (let k = 0; k < 3; k++) add('stone', box(w * 0.5 - k * 0.6, 0.18, 0.4), 0, -0.18 * k + 0.32, d / 2 + 0.6 + k * 0.4, 0, PALETTE.stoneWarm);
    const colH = 4.6, spacing = 2.6, nx = Math.round(w / spacing), drum = this.b.shared('drum', () => cyl(0.34, 0.34, 0.75, 14));
    for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) {
      const lx = -w / 2 + i * w / nx, lz = sz * d / 2;
      const rot = decay * (0.4 + 0.6 * (lz < 0 ? 1 : 0.5)) * (0.6 + 0.8 * Math.abs(lx) / w); // further from the entrance (front, +z) → more ruined
      const keep = rng.chance(1 - rot * 0.7);
      const h = keep ? colH * Math.max(0.15, 1 - rot * rng.range(0.3, 1.3)) : 0;
      if (h > 0) {
        add('marble', lathe([[0.48, 0], [0.42, 0.15], [0.34, 0.3], [0.31, h * 0.9], [0.34, h]], 14), lx, 0.5, lz, 0, 0xfff4e8);
        if (h > colH * 0.95) add('marble', box(0.95, 0.3, 0.95), lx, 0.5 + h, lz, 0, 0xfff4e8);
        else add('marble', roughen(cyl(0.33, 0.3, 0.18, 10), 0.06, 4, i), lx, 0.5 + h - 0.05, lz, 0, 0xfff4e8);
      }
      if (!keep || h < colH * 0.6) { // fallen drums nearby, lying down
        const n = rng.int(1, 3);
        for (let k = 0; k < n; k++) batch.instance('drum', drum, 'marble', new Matrix4().multiplyMatrices(root, mat(lx + rng.range(-1.6, 1.6), 0.5 + 0.34, lz + sz * rng.range(0.8, 2.4), rng.range(0, 6), 0, Math.PI / 2)), 0xf0e8e0);
      }
    }
    // back wall: jagged top profile, broken window
    const s = new Shape(); s.moveTo(-w / 2, 0); let px = -w / 2;
    s.lineTo(-w / 2, 3.5);
    while (px < w / 2) { px = Math.min(w / 2, px + rng.range(0.6, 1.6)); s.lineTo(px, 3.5 - decay * rng.range(0, 3) * (0.5 + Math.abs(px) / w)); }
    s.lineTo(w / 2, 0); s.closePath();
    add('stone', new ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false }), 0, 0.5, -d / 2 - 1.6, 0, PALETTE.stoneCool);
    // scattered blocks + creeping ivy
    for (let k = 0; k < 10; k++) add('stone', roughen(box(rng.range(0.4, 0.9), rng.range(0.3, 0.5), rng.range(0.4, 0.7)), 0.05, 3, k), rng.range(-w / 2 - 2, w / 2 + 2), 0.0, rng.range(-d / 2 - 3, d / 2 + 3), rng.range(0, 6), PALETTE.stoneCool, rng.range(-0.2, 0.2));
    const leaf = this.b.shared('vine-leaf', () => ico(0.18, 0));
    for (let k = 0; k < 60; k++) batch.instance('vine-leaf', leaf, 'foliage', new Matrix4().multiplyMatrices(root, mat(rng.range(-w / 2, w / 2), 0.6 + rng.next() * 2.6 * (1 - decay * 0.3), -d / 2 - 1.2 + rng.range(-0.1, 0.1), rng.range(0, 6))), new Color(PALETTE.turquoise).multiplyScalar(rng.range(0.5, 0.8)));
  }

  // cosmic structure: glowing core, orbiting rings, floating shards (animated)
  cosmic({ x, y, z, scale = 1, kind = 'armillary', seed = 111 }) {
    const rng = this.b.rng.fork(seed), g = new Group(); g.position.set(x, y, z); g.scale.setScalar(scale); g.name = 'cosmic-' + kind;
    const lib = this.b.lib, rings = [];
    const colorize = (geo, c) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3); const cc = new Color(c); for (let i = 0; i < n; i++) a.set([cc.r, cc.g, cc.b], i * 3); geo.setAttribute('color', new Float32BufferAttribute(a, 3)); return geo; };
    const core = new Mesh(colorize(sphere(1, 24, 16), new Color(2.4, 2.0, 1.2)), lib.get('glow')); g.add(core);
    const palette = [new Color(0.4, 1.8, 2.2), new Color(2.4, 1.5, 0.5), new Color(2.0, 0.6, 1.4)];
    const n = kind === 'gate' ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const R = kind === 'gate' ? 6 : 2.4 + i * 1.1;
      const ring = new Mesh(colorize(torus(R, kind === 'gate' ? 0.35 : 0.07, 6, 64), palette[i % 3]), lib.get('cosmic'));
      ring.rotation.set(rng.range(0, Math.PI), rng.range(0, Math.PI), 0);
      if (kind === 'gate') ring.rotation.set(0, 0, 0);
      g.add(ring); rings.push({ m: ring, s: rng.range(0.1, 0.3) * rng.sign() });
    }
    const shardGeo = this.b.shared('shard', () => ico(0.35, 0).scale(0.6, 1.6, 0.6));
    const shards = [];
    for (let i = 0; i < 14; i++) {
      const s = new Mesh(shardGeo, lib.get('cosmic')); const a = (i / 14) * Math.PI * 2, r = (kind === 'gate' ? 7.2 : 5.5) + rng.range(-0.5, 0.8);
      s.position.set(Math.cos(a) * r, rng.range(-1.5, 1.5), Math.sin(a) * r); s.rotation.set(rng.range(0, 3), rng.range(0, 3), 0);
      g.add(s); shards.push({ m: s, a, r, y: s.position.y, sp: rng.range(0.05, 0.15) });
    }
    if (!shardGeo.attributes.color) colorize(shardGeo, new Color(0.6, 1.4, 1.8));
    this.b.tracker.track(g);
    this.animators.push((dt) => {
      const t = G.uTime.value;
      rings.forEach((r) => { r.m.rotation.y += r.s * dt; r.m.rotation.x += r.s * 0.3 * dt; });
      shards.forEach((s) => { s.a += s.sp * dt; s.m.position.set(Math.cos(s.a) * s.r, s.y + Math.sin(t * 0.7 + s.r) * 0.4, Math.sin(s.a) * s.r); s.m.rotation.y += dt * 0.4; });
      core.scale.setScalar(1 + Math.sin(t * 1.2) * 0.06);
    });
    return { group: g, emitter: { pos: new Vector3(x, y, z), color: 0x9ae8ff, intensity: 14, range: 22 } };
  }

  // a group that bobs slowly (floating islands)
  bob(object, { amp = 0.4, speed = 0.35, phase = 0 } = {}) {
    const y0 = object.position.y;
    this.animators.push(() => { object.position.y = y0 + Math.sin(G.uTime.value * speed + phase) * amp; });
  }

  update(dt, camera) { for (const a of this.animators) a(dt, camera); }
}
