// The town in 3D and the round itself: the ground (with the hole cut through it by a shader),
// the hole's walls, everything in town as instanced models, things tipping into the hole and
// falling, the hole growing, the follow camera, and an autopilot for the title screen.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { baseH, baseR, models, tintsFor } from "./models";

export interface Obj {
  id: number;
  kind: string;
  x: number;
  z: number;
  rot: number;
  r: number;
  h: number;
  value: number;
  tint: number;
}

export interface Town {
  n: number;
  name: string;
  theme: string;
  size: number;
  roads_x: number[];
  roads_z: number[];
  road_w: number;
  blocks: string[];
  cols: number;
  objects: Obj[];
  time: number;
  goals: [number, number, number];
  total: number;
  radii: number[];
  steps: number[];
  start_size: number;
  speed: number;
  start: [number, number];
}

export interface WorldEvents {
  swallowed(o: Obj, combo: number): void;
  grew(size: number): void;
}

interface Item {
  o: Obj;
  mesh: THREE.InstancedMesh;
  idx: number;
  state: 0 | 1 | 2; // standing, falling, gone
  t: number;
  fx: number;
  fz: number;
  tilt: number;
  wob: number;
}

const THEME_SKY: Record<string, string> = { main: "#BFE6F2", bazaar: "#F7D9B5", suburb: "#C9EBD2", harbour: "#BFDDF5", downtown: "#C9D2EE" };

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(48, 1, 0.1, 400);
  town!: Town;
  private items: Item[] = [];
  private cells = new Map<number, Item[]>();
  private cellSize = 6;
  private sun!: THREE.DirectionalLight;
  private groundMat!: THREE.MeshStandardMaterial;
  private holeWall!: THREE.Mesh;
  private holeLip!: THREE.Mesh;
  private uniforms = { uHole: { value: new THREE.Vector3(0, 0, 1) } };
  pos = new THREE.Vector2();
  vel = new THREE.Vector2();
  radius = 1;
  private targetR = 1;
  size = 0;
  score = 0;
  eaten: number[] = [];
  private combo = 0;
  private lastEat = -10;
  time = 0;
  autopilot = false;
  private autoTarget: Item | null = null;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private ro: ResizeObserver;
  private w = 1;
  private h = 1;
  private shake = 0;

  constructor(private canvas: HTMLCanvasElement, private ev: WorldEvents) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  dispose(): void {
    this.ro.disconnect();
    this.renderer.dispose();
  }

  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  load(t: Town): void {
    this.town = t;
    this.scene.clear();
    this.items = [];
    this.cells.clear();
    this.eaten = [];
    this.score = 0;
    this.combo = 0;
    this.time = 0;
    this.size = t.start_size;
    this.radius = this.targetR = t.radii[this.size];
    this.pos.set(t.start[0], t.start[1]);
    this.vel.set(0, 0);
    const sky = THEME_SKY[t.theme] ?? "#BFE6F2";
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 40, 120);

    this.scene.add(new THREE.HemisphereLight("#ffffff", "#7a8a6a", 1.0));
    this.sun = new THREE.DirectionalLight("#fff1dc", 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -26;
    sc.right = sc.top = 26;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);

    this.buildGround(t);
    this.buildHole();
    this.buildObjects(t);
    this.placeHole();
    this.camPos.copy(this.camGoal());
    this.camLook.set(this.pos.x, 0, this.pos.y);
  }

  // ---- ground ----

  private buildGround(t: Town): void {
    const px = 18;
    const S = Math.ceil(t.size * px);
    const c = document.createElement("canvas");
    c.width = c.height = Math.min(2048, S);
    const k = c.width / t.size;
    const g = c.getContext("2d")!;
    const grass = t.theme === "harbour" ? "#8FCB7A" : "#8ED07A";
    g.fillStyle = "#D8D2C4";
    g.fillRect(0, 0, c.width, c.height);
    const block = (t.size - (t.cols + 1) * t.road_w) / t.cols;
    t.blocks.forEach((b, i) => {
      const bx = i % t.cols;
      const bz = Math.floor(i / t.cols);
      const x0 = (t.roads_x[bx] + t.road_w / 2) * k;
      const z0 = (t.roads_z[bz] + t.road_w / 2) * k;
      const s = block * k;
      g.fillStyle = b === "park" || b === "landmark" || b === "houses" ? grass : b === "parking" ? "#A9AAB0" : "#E7DCC8";
      g.fillRect(x0, z0, s, s);
      if (b === "parking") {
        g.strokeStyle = "rgba(255,255,255,0.8)";
        g.lineWidth = 0.08 * k;
        for (let i2 = 0; i2 <= 4; i2++) {
          const x = x0 + (0.3 + i2 * 2.6) * k;
          g.beginPath();
          g.moveTo(x, z0 + 0.8 * k);
          g.lineTo(x, z0 + 4 * k);
          g.moveTo(x, s + z0 - 0.8 * k);
          g.lineTo(x, s + z0 - 4 * k);
          g.stroke();
        }
      }
      if (b === "landmark" || b === "park") {
        g.fillStyle = "#E3D3B0";
        g.beginPath();
        g.arc(x0 + s / 2, z0 + s / 2, (b === "landmark" ? 5.8 : 2.3) * k, 0, 7);
        g.fill();
        g.fillRect(x0 + s / 2 - 0.6 * k, z0, 1.2 * k, s);
      }
      if (b === "houses") {
        g.fillStyle = "#E7DCC8";
        g.fillRect(x0 + s / 2 - 0.7 * k, z0, 1.4 * k, s);
      }
    });
    // roads, pavements, markings
    for (const r of t.roads_x) {
      g.fillStyle = "#C2BCB0";
      g.fillRect((r - t.road_w / 2) * k, 0, t.road_w * k, c.height);
      g.fillStyle = "#5A5D66";
      g.fillRect((r - t.road_w / 2 + 0.35) * k, 0, (t.road_w - 0.7) * k, c.height);
    }
    for (const r of t.roads_z) {
      g.fillStyle = "#C2BCB0";
      g.fillRect(0, (r - t.road_w / 2) * k, c.width, t.road_w * k);
      g.fillStyle = "#5A5D66";
      g.fillRect(0, (r - t.road_w / 2 + 0.35) * k, c.width, (t.road_w - 0.7) * k);
    }
    g.fillStyle = "rgba(255,255,255,0.85)";
    for (const r of t.roads_x) for (let z = 0; z < t.size; z += 2) if (!t.roads_z.some((q) => Math.abs(q - z) < t.road_w / 2 + 0.3)) g.fillRect((r - 0.06) * k, z * k, 0.12 * k, 1 * k);
    for (const r of t.roads_z) for (let x = 0; x < t.size; x += 2) if (!t.roads_x.some((q) => Math.abs(q - x) < t.road_w / 2 + 0.3)) g.fillRect(x * k, (r - 0.06) * k, 1 * k, 0.12 * k);
    // zebra crossings next to junctions
    for (const rx of t.roads_x)
      for (const rz of t.roads_z)
        for (let i = -1; i <= 1; i++) {
          g.fillRect((rx - 1.1 + i * 0.75) * k, (rz + t.road_w / 2 + 0.1) * k, 0.4 * k, 0.9 * k);
          g.fillRect((rx + t.road_w / 2 + 0.1) * k, (rz - 1.1 + i * 0.75) * k, 0.9 * k, 0.4 * k);
        }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.groundMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
    this.cutHole(this.groundMat);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(t.size, t.size), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(t.size / 2, 0, t.size / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);
    // the country round the town
    const outer = new THREE.MeshStandardMaterial({ color: t.theme === "harbour" ? "#5FA8D8" : "#7DBE6A", roughness: 1 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(t.size * 0.72, t.size * 4, 48, 1), outer);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(t.size / 2, -0.02, t.size / 2);
    this.scene.add(ring);
    const fill = [
      [t.size / 2, -t.size * 0.25, t.size * 1.5, t.size * 0.5],
      [t.size / 2, t.size * 1.25, t.size * 1.5, t.size * 0.5],
      [-t.size * 0.25, t.size / 2, t.size * 0.5, t.size],
      [t.size * 1.25, t.size / 2, t.size * 0.5, t.size],
    ];
    for (const [x, z, w, d] of fill) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), outer);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, -0.02, z);
      this.scene.add(m);
    }
  }

  /** Cuts the hole out of a ground material and darkens its rim. */
  private cutHole(mat: THREE.MeshStandardMaterial): void {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uHole = this.uniforms.uHole;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWorldP;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWorldP;\nuniform vec3 uHole;")
        .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nfloat hd = distance(vWorldP.xz, uHole.xy);\nif (hd < uHole.z) discard;")
        .replace("#include <map_fragment>", "#include <map_fragment>\nfloat rim = 1.0 - smoothstep(uHole.z, uHole.z + 0.25 + uHole.z * 0.12, hd);\ndiffuseColor.rgb *= 1.0 - 0.6 * rim;");
    };
  }

  private buildHole(): void {
    // walls: an open tube seen from inside, dark towards the bottom
    const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 6, true);
    const pos = geo.getAttribute("position");
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + 0.5; // 0 bottom .. 1 top
      const v = 0.015 + 0.11 * Math.pow(y, 3);
      col[i * 3] = v * 0.85;
      col[i * 3 + 1] = v * 0.8;
      col[i * 3 + 2] = v * 1.1;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.translate(0, -0.5, 0);
    this.holeWall = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
    this.scene.add(this.holeWall);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: "#050508" }));
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = -0.999;
    this.holeWall.add(bottom);
    this.holeLip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 64), new THREE.MeshStandardMaterial({ color: "#6c3ce0", emissive: "#3a1a8a", emissiveIntensity: 0.6, roughness: 0.5 }));
    this.holeLip.rotation.x = Math.PI / 2;
    this.scene.add(this.holeLip);
  }

  private buildObjects(t: Town): void {
    const byKind = new Map<string, Obj[]>();
    for (const o of t.objects) {
      if (!byKind.has(o.kind)) byKind.set(o.kind, []);
      byKind.get(o.kind)!.push(o);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, flatShading: true });
    const m4 = new THREE.Matrix4();
    for (const [kind, list] of byKind) {
      const geo = (models[kind] ?? models.crate)();
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const tints = tintsFor(kind);
      list.forEach((o, idx) => {
        const it: Item = { o, mesh, idx, state: 0, t: 0, fx: 0, fz: 0, tilt: 0, wob: 0 };
        this.items[o.id] = it;
        m4.copy(this.matrixFor(it));
        mesh.setMatrixAt(idx, m4);
        if (tints.length) mesh.setColorAt(idx, new THREE.Color(tints[o.tint % tints.length]));
        else mesh.setColorAt(idx, new THREE.Color("#ffffff"));
        const key = this.cellKey(o.x, o.z);
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key)!.push(it);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh);
    }
  }

  private cellKey(x: number, z: number): number {
    return Math.floor(x / this.cellSize) * 1000 + Math.floor(z / this.cellSize);
  }

  private matrixFor(it: Item): THREE.Matrix4 {
    const o = it.o;
    const s = o.r / (baseR[o.kind] ?? o.r);
    const sy = baseH[o.kind] ? o.h / baseH[o.kind] : s;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.rot, 0));
    let x = o.x;
    let z = o.z;
    let y = 0;
    if (it.state === 1 || it.tilt > 0 || it.wob > 0) {
      // tip towards the hole's centre and drop
      const dx = this.pos.x - o.x;
      const dz = this.pos.y - o.z;
      const d = Math.hypot(dx, dz) || 1;
      const axis = new THREE.Vector3(dz / d, 0, -dx / d);
      const tilt = it.tilt + Math.sin(it.wob * 30) * 0.06 * it.wob;
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, tilt));
      if (it.state === 1) {
        const k = Math.min(1, it.t * 2.2);
        x = THREE.MathUtils.lerp(o.x, this.pos.x + it.fx, k);
        z = THREE.MathUtils.lerp(o.z, this.pos.y + it.fz, k);
        y = -9 * it.t * it.t - 0.4 * it.t;
      }
    }
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, sy, s));
  }

  private placeHole(): void {
    this.uniforms.uHole.value.set(this.pos.x, this.pos.y, this.radius);
    this.holeWall.position.set(this.pos.x, 0.0, this.pos.y);
    this.holeWall.scale.set(this.radius, 9 + this.radius, this.radius);
    this.holeLip.position.set(this.pos.x, 0.01, this.pos.y);
    this.holeLip.scale.setScalar(this.radius);
  }

  private camGoal(): THREE.Vector3 {
    const d = 15 + this.radius * 5.2;
    return new THREE.Vector3(this.pos.x, d * 0.88, this.pos.y + d * 0.55);
  }

  /** Steering: a direction in screen space (right, up), length 0..1. */
  steer(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len < 0.001) {
      this.vel.set(0, 0);
      return;
    }
    const sp = this.town.speed * (1 + this.size * 0.06) * Math.min(1, len);
    this.vel.set((dx / len) * sp, (-dy / len) * sp);
  }

  // ---- the round ----

  step(dt: number, playing: boolean): void {
    if (!this.town) return;
    this.time += dt;
    if (this.autopilot) this.autoSteer();
    if (playing || this.autopilot) {
      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;
      const m = this.radius * 0.6;
      this.pos.x = THREE.MathUtils.clamp(this.pos.x, m, this.town.size - m);
      this.pos.y = THREE.MathUtils.clamp(this.pos.y, m, this.town.size - m);
    }
    this.radius += (this.targetR - this.radius) * Math.min(1, dt * 6);
    this.placeHole();
    this.checkSwallow(dt);
    this.animateItems(dt);
    // camera follows, easing; a little shake when something big goes in
    const goal = this.camGoal();
    this.camPos.lerp(goal, Math.min(1, dt * 3));
    this.camLook.lerp(new THREE.Vector3(this.pos.x, 0, this.pos.y - 1), Math.min(1, dt * 4));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.5;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.5;
    }
    this.camera.lookAt(this.camLook);
    this.sun.position.set(this.pos.x - 14, 30, this.pos.y + 10);
    this.sun.target.position.set(this.pos.x, 0, this.pos.y);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 30 + this.radius * 6;
    fog.far = 90 + this.radius * 12;
    this.renderer.render(this.scene, this.camera);
  }

  private near(r: number): Item[] {
    const out: Item[] = [];
    const reach = r + 6;
    const x0 = Math.floor((this.pos.x - reach) / this.cellSize);
    const x1 = Math.floor((this.pos.x + reach) / this.cellSize);
    const z0 = Math.floor((this.pos.y - reach) / this.cellSize);
    const z1 = Math.floor((this.pos.y + reach) / this.cellSize);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (const it of this.cells.get(x * 1000 + z) ?? []) out.push(it);
    return out;
  }

  private checkSwallow(dt: number): void {
    const R = this.radius;
    for (const it of this.near(R)) {
      if (it.state !== 0) continue;
      const o = it.o;
      const d = Math.hypot(o.x - this.pos.x, o.z - this.pos.y);
      if (o.r < R * 0.92 && d < R - o.r * 0.35) {
        it.state = 1;
        it.t = 0;
        it.tilt = 0;
        const a = Math.random() * Math.PI * 2;
        const rr = Math.max(0, R - o.r) * 0.4 * Math.random();
        it.fx = Math.cos(a) * rr;
        it.fz = Math.sin(a) * rr;
      } else if (d < R + o.r * 0.5) {
        // too big, or only half over: it leans and wobbles at the edge
        it.tilt = Math.min(0.35, it.tilt + dt * 0.8) * (o.r < R * 0.92 ? 1 : 0.4);
        it.wob = 1;
      } else if (it.tilt > 0) {
        it.tilt = Math.max(0, it.tilt - dt * 1.5);
      }
    }
  }

  private animateItems(dt: number): void {
    const touched = new Set<THREE.InstancedMesh>();
    for (const it of this.near(this.radius + 4)) {
      if (it.state === 2) continue;
      if (it.state === 1) {
        it.t += dt;
        it.tilt = Math.min(1.6, it.tilt + dt * 4);
        if (it.t > 0.55 + it.o.h * 0.04) {
          it.state = 2;
          it.mesh.setMatrixAt(it.idx, new THREE.Matrix4().makeScale(0, 0, 0));
          touched.add(it.mesh);
          this.eat(it);
          continue;
        }
      }
      if (it.wob > 0) it.wob = Math.max(0, it.wob - dt * 2);
      if (it.state === 1 || it.tilt > 0 || it.wob > 0) {
        it.mesh.setMatrixAt(it.idx, this.matrixFor(it));
        touched.add(it.mesh);
      }
    }
    touched.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  }

  private eat(it: Item): void {
    this.eaten.push(it.o.id);
    this.score += it.o.value;
    this.combo = this.time - this.lastEat < 0.6 ? this.combo + 1 : 1;
    this.lastEat = this.time;
    if (it.o.value >= 20) this.shake = Math.min(1.2, 0.3 + it.o.value / 120);
    this.ev.swallowed(it.o, this.combo);
    let s = this.size;
    for (let i = 0; i < this.town.steps.length; i++) if (this.score >= this.town.steps[i]) s = Math.max(s, i);
    s = Math.min(s, this.town.radii.length - 1);
    if (s > this.size) {
      this.size = s;
      this.targetR = this.town.radii[s];
      this.ev.grew(s);
    }
  }

  /** Share of the town's value swallowed so far. */
  pct(): number {
    return this.score / Math.max(1, this.town.total);
  }

  allGone(): boolean {
    return this.eaten.length >= this.town.objects.length;
  }

  // ---- autopilot (title screen, tests) ----

  private autoSteer(): void {
    const R = this.radius;
    const ok = (it: Item) => it.state === 0 && it.o.r < R * 0.92;
    if (!this.autoTarget || !ok(this.autoTarget) || Math.random() < 0.01) {
      let best: Item | null = null;
      let bs = -Infinity;
      for (const it of this.items) {
        if (!it || !ok(it)) continue;
        const d = Math.hypot(it.o.x - this.pos.x, it.o.z - this.pos.y);
        const s = it.o.value * 3 - d;
        if (s > bs) {
          bs = s;
          best = it;
        }
      }
      this.autoTarget = best;
    }
    const t = this.autoTarget;
    if (!t) return this.vel.set(0, 0) as unknown as void;
    const dx = t.o.x - this.pos.x;
    const dz = t.o.z - this.pos.y;
    const d = Math.hypot(dx, dz) || 1;
    const sp = this.town.speed * (1 + this.size * 0.06) * Math.min(1, d / 2);
    this.vel.set((dx / d) * sp, (dz / d) * sp);
  }

  /** Where the hole is on screen (CSS px), for floating labels. */
  holeOnScreen(): { x: number; y: number } {
    const v = new THREE.Vector3(this.pos.x, 0, this.pos.y).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h };
  }
}
