/**
 * Hero 3D interaktif (Three.js) — terinspirasi lusion.co.
 *
 * Isi scene:
 *   • Shape beragam (torus, bola, ikosahedron, kapsul, kerucut, oktahedron,
 *     knot, cincin, kubus rounded, dodekahedron, piringan) berwarna biru/amber.
 *   • Kertas putih bergaya CV, Resume, dan Portofolio yang melambai (vertex
 *     curl) agar kontras dengan latar biru hero.
 *
 * Interaksi:
 *   • Kamera bergeser mengikuti kursor → parallax kedalaman.
 *   • Tiap objek didorong menjauh dari kursor (spring + damping) dan miring
 *     ke arah kursor; kertas melengkung lebih kuat saat kursor dekat.
 *   • Scroll → objek naik dengan kecepatan berbeda per kedalaman.
 *   • Loop render hanya jalan saat hero terlihat (hemat baterai).
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const CAM_Z = 14;
const FOV = 38;

type PaperKind = "cv" | "resume" | "portfolio";

interface Item {
  group: THREE.Group;
  mesh: THREE.Mesh;
  /** posisi rumah (normalized screen -1..1) */
  hx: number;
  hy: number;
  z: number;
  size: number;
  spin: THREE.Vector3;
  phase: number;
  floatAmp: number;
  off: THREE.Vector2;
  vel: THREE.Vector2;
  tilt: THREE.Vector2;
  appear: number; // 0..1 entrance progress
  delay: number;
  paper?: { geo: THREE.PlaneGeometry; base: Float32Array; curl: number; curlTarget: number };
}

let started = false;

// ── Tekstur kertas (Canvas 2D) ────────────────────────────────────────
const W = 512;
const H = 724;

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

function lines(c: CanvasRenderingContext2D, x: number, y: number, w: number, n: number, gap = 20, color = "#cbd5e1"): number {
  const widths = [1, 0.92, 0.97, 0.7, 0.85, 0.6];
  for (let i = 0; i < n; i++) {
    rr(c, x, y, w * widths[i % widths.length], 9, 4.5, color);
    y += gap;
  }
  return y;
}

function paperTexture(kind: PaperKind): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, W, H);

  if (kind === "cv") {
    const g = c.createLinearGradient(40, 40, 120, 120);
    g.addColorStop(0, "#3b82f6");
    g.addColorStop(1, "#22d3ee");
    c.beginPath();
    c.arc(88, 92, 44, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    rr(c, 154, 64, 230, 20, 10, "#0f172a");
    rr(c, 154, 98, 150, 12, 6, "#2563eb");
    rr(c, 154, 120, 190, 8, 4, "#cbd5e1");
    rr(c, 40, 168, W - 80, 2, 1, "#e2e8f0");
    let y = 196;
    for (let s = 0; s < 3; s++) {
      rr(c, 40, y, 130, 14, 7, "#2563eb");
      y += 36;
      y = lines(c, 40, y, W - 80, 4);
      y += 16;
    }
    rr(c, 40, y, 70, 22, 11, "#dbeafe");
    rr(c, 118, y, 90, 22, 11, "#fde68a");
    rr(c, 216, y, 60, 22, 11, "#dbeafe");
  } else if (kind === "resume") {
    rr(c, 0, 0, 176, H, 0, "#1e3a8a");
    c.beginPath();
    c.arc(88, 100, 46, 0, Math.PI * 2);
    c.fillStyle = "#93c5fd";
    c.fill();
    rr(c, 32, 176, 112, 10, 5, "#bfdbfe");
    rr(c, 32, 198, 80, 8, 4, "#60a5fa");
    let y = 262;
    for (let i = 0; i < 5; i++) {
      rr(c, 32, y, 100, 8, 4, "#93c5fd");
      rr(c, 32, y + 14, 112, 7, 3.5, "rgba(255,255,255,0.18)");
      rr(c, 32, y + 14, 40 + ((i * 23) % 60), 7, 3.5, "#fbbf24");
      y += 44;
    }
    rr(c, 208, 56, 250, 22, 11, "#0f172a");
    rr(c, 208, 92, 170, 11, 5.5, "#2563eb");
    y = 150;
    for (let s = 0; s < 3; s++) {
      rr(c, 208, y, 120, 13, 6.5, "#1e3a8a");
      y += 34;
      y = lines(c, 208, y, 270, 4);
      y += 20;
    }
  } else {
    const g = c.createLinearGradient(0, 0, W, 300);
    g.addColorStop(0, "#2563eb");
    g.addColorStop(0.6, "#38bdf8");
    g.addColorStop(1, "#fcd34d");
    rr(c, 28, 28, W - 56, 280, 22, g);
    c.beginPath();
    c.arc(W / 2, 308, 52, 0, Math.PI * 2);
    c.fillStyle = "#ffffff";
    c.fill();
    c.beginPath();
    c.arc(W / 2, 308, 42, 0, Math.PI * 2);
    c.fillStyle = "#1d4ed8";
    c.fill();
    rr(c, W / 2 - 110, 378, 220, 20, 10, "#0f172a");
    rr(c, W / 2 - 80, 410, 160, 11, 5.5, "#94a3b8");
    const cols = ["#dbeafe", "#fef3c7", "#cffafe", "#e0e7ff"];
    for (let i = 0; i < 4; i++) {
      const x = 40 + (i % 2) * 220;
      const yy = 452 + Math.floor(i / 2) * 120;
      rr(c, x, yy, 200, 100, 14, cols[i]);
      rr(c, x + 16, yy + 20, 90, 10, 5, "#1e3a8a");
      rr(c, x + 16, yy + 44, 140, 8, 4, "#94a3b8");
      rr(c, x + 16, yy + 62, 110, 8, 4, "#94a3b8");
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ── Definisi isi scene ────────────────────────────────────────────────
type ShapeDef = {
  geo: () => THREE.BufferGeometry;
  color: number;
  hx: number;
  hy: number;
  z: number;
  size: number;
  flat?: boolean;
};

const SHAPES: ShapeDef[] = [
  { geo: () => new THREE.TorusGeometry(0.7, 0.26, 32, 64), color: 0x60a5fa, hx: -0.42, hy: 0.7, z: 0, size: 1.15 },
  { geo: () => new THREE.SphereGeometry(0.55, 48, 48), color: 0xfcd34d, hx: 0.3, hy: 0.72, z: 1.5, size: 1.0 },
  { geo: () => new THREE.IcosahedronGeometry(0.75, 0), color: 0x22d3ee, hx: 0.97, hy: 0.12, z: -2, size: 1.2, flat: true },
  { geo: () => new THREE.CapsuleGeometry(0.28, 0.9, 12, 24), color: 0x93c5fd, hx: -0.96, hy: -0.5, z: 0.5, size: 1.2 },
  { geo: () => new THREE.ConeGeometry(0.55, 1.1, 40), color: 0xfbbf24, hx: 0.42, hy: -0.78, z: 0, size: 1.0 },
  { geo: () => new THREE.OctahedronGeometry(0.7), color: 0x3b82f6, hx: -0.28, hy: -0.82, z: 1.2, size: 1.0, flat: true },
  { geo: () => new THREE.TorusKnotGeometry(0.42, 0.14, 140, 18), color: 0xe0f2fe, hx: 0.98, hy: -0.72, z: -1, size: 1.2 },
  { geo: () => new THREE.TorusGeometry(0.5, 0.07, 16, 64), color: 0xfde68a, hx: -0.66, hy: 0.9, z: 2, size: 1.1 },
  { geo: () => new RoundedBoxGeometry(0.9, 0.9, 0.9, 4, 0.2), color: 0x1d4ed8, hx: 0.72, hy: 0.9, z: -1.5, size: 1.0 },
  { geo: () => new THREE.DodecahedronGeometry(0.5), color: 0xa5f3fc, hx: -0.97, hy: 0.55, z: -1, size: 0.9, flat: true },
  { geo: () => new THREE.CylinderGeometry(0.6, 0.6, 0.16, 48), color: 0xf59e0b, hx: 0.1, hy: -0.96, z: -2, size: 0.9 },
  { geo: () => new THREE.SphereGeometry(0.28, 32, 32), color: 0x2563eb, hx: -0.12, hy: 0.93, z: 2.5, size: 1.0 },
  { geo: () => new THREE.SphereGeometry(0.2, 32, 32), color: 0xfef3c7, hx: 0.62, hy: -0.3, z: 3, size: 1.0 },
];

type PaperDef = { kind: PaperKind; hx: number; hy: number; z: number; size: number; rot: number };

const PAPERS: PaperDef[] = [
  { kind: "cv", hx: -0.88, hy: 0.2, z: 0.5, size: 1.0, rot: 0.22 },
  { kind: "resume", hx: 0.9, hy: 0.34, z: -0.5, size: 0.95, rot: -0.2 },
  { kind: "portfolio", hx: 0.66, hy: -0.46, z: 1.4, size: 1.1, rot: 0.15 },
  { kind: "portfolio", hx: -0.56, hy: -0.52, z: -1.2, size: 0.85, rot: -0.28 },
  { kind: "cv", hx: 0.18, hy: 0.98, z: -3, size: 0.7, rot: 0.4 },
  { kind: "resume", hx: -0.2, hy: -1.02, z: -3.5, size: 0.7, rot: -0.35 },
];

const visH = (z: number): number => 2 * Math.tan((FOV * Math.PI) / 360) * (CAM_Z - z);

export function initHero3D(): void {
  if (started) return;
  const hero = document.getElementById("hero");
  const canvas = document.getElementById("hero-canvas") as HTMLCanvasElement | null;
  const landing = document.getElementById("view-landing");
  if (!hero || !canvas || !landing) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    // WebGL tidak tersedia → tampilkan teks saja.
    hero.classList.add("hero-ready");
    return;
  }
  started = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 0, CAM_Z);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x1e3a8a, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(4, 7, 9);
  scene.add(key);
  const rim = new THREE.PointLight(0xfbbf24, 60, 40, 2);
  rim.position.set(-8, -4, 5);
  scene.add(rim);
  const cyan = new THREE.PointLight(0x22d3ee, 45, 40, 2);
  cyan.position.set(8, 3, 4);
  scene.add(cyan);

  const items: Item[] = [];
  let order = 0;

  const makeBase = (hx: number, hy: number, z: number, size: number): Omit<Item, "mesh" | "group" | "paper"> => ({
    hx,
    hy,
    z,
    size,
    spin: new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.3),
    phase: Math.random() * Math.PI * 2,
    floatAmp: 0.12 + Math.random() * 0.14,
    off: new THREE.Vector2(),
    vel: new THREE.Vector2(),
    tilt: new THREE.Vector2(),
    appear: 0,
    delay: 0.08 * order++,
  });

  for (const d of SHAPES) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: d.color,
      roughness: 0.3,
      metalness: 0.05,
      clearcoat: 0.7,
      clearcoatRoughness: 0.25,
      flatShading: !!d.flat,
    });
    const mesh = new THREE.Mesh(d.geo(), mat);
    const group = new THREE.Group();
    group.add(mesh);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    scene.add(group);
    items.push({ ...makeBase(d.hx, d.hy, d.z, d.size), group, mesh });
  }

  const textures: Partial<Record<PaperKind, THREE.CanvasTexture>> = {};
  for (const d of PAPERS) {
    const tex = (textures[d.kind] ??= paperTexture(d.kind));
    const geo = new THREE.PlaneGeometry(2.2, 3.1, 14, 20);
    const base = (geo.attributes.position.array as Float32Array).slice();
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.28,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.z = d.rot;
    const group = new THREE.Group();
    group.add(mesh);
    scene.add(group);
    const b = makeBase(d.hx, d.hy, d.z, d.size);
    b.spin.set(0.12, 0.28, 0.05);
    b.floatAmp = 0.2;
    items.push({ ...b, group, mesh, paper: { geo, base, curl: 0.5, curlTarget: 0.5 } });
  }

  // ── State ──────────────────────────────────────────────────────────
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, active: false };
  let width = 1;
  let height = 1;
  let unit = 1;
  let visible = true;
  let running = false;
  let raf = 0;
  let last = performance.now();
  let t0 = last;
  let scrollY = 0;

  const resize = (): void => {
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    if (w === 0 || h === 0) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Skala objek mengikuti lebar viewport (ponsel → lebih kecil).
    unit = Math.min(1.1, Math.max(0.5, (visH(0) * camera.aspect) / 17));
    items.forEach((it) => it.group.scale.setScalar(it.size * unit * Math.max(0.0001, it.appear)));
  };
  new ResizeObserver(resize).observe(hero);
  resize();

  const onMove = (e: PointerEvent): void => {
    const r = hero.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    pointer.active = true;
  };
  hero.addEventListener("pointermove", onMove, { passive: true });
  hero.addEventListener("pointerdown", onMove, { passive: true });
  hero.addEventListener("pointerleave", () => (pointer.active = false), { passive: true });

  const ease = (x: number): number => 1 - Math.pow(1 - x, 4);
  const backOut = (x: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };

  const frame = (now: number): void => {
    raf = 0;
    if (!visible || document.hidden || landing.classList.contains("hidden") || hero.clientWidth === 0) {
      running = false;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;

    // Pointer halus + kembali ke tengah saat idle.
    const tx = pointer.active ? pointer.x : 0;
    const ty = pointer.active ? pointer.y : 0;
    pointer.sx += (tx - pointer.sx) * Math.min(1, dt * 4);
    pointer.sy += (ty - pointer.sy) * Math.min(1, dt * 4);

    camera.position.x = pointer.sx * 0.9;
    camera.position.y = pointer.sy * 0.55;
    camera.lookAt(0, 0, 0);

    const prog = Math.min(1.3, scrollY / Math.max(1, height));
    const aspect = camera.aspect;

    for (const it of items) {
      // Entrance
      if (it.appear < 1) {
        const p = Math.max(0, Math.min(1, (t - 0.25 - it.delay) / 1.1));
        it.appear = p;
      }
      const sc = it.size * unit * (it.appear > 0 ? backOut(it.appear) : 0.0001);
      it.group.scale.setScalar(Math.max(0.0001, sc));

      const vh = visH(it.z);
      const vw = vh * aspect;
      const bx = it.hx * vw * 0.5;
      // Layar sempit: heading memenuhi lebar → dorong objek ke pita atas/bawah
      // supaya kertas putih tidak berada di belakang teks putih.
      let hy = it.hy;
      if (aspect < 1.6 && Math.abs(it.hx) < 1.05) {
        const band = aspect < 1 ? 0.66 : 0.6;
        if (Math.abs(hy) < band) hy = (hy >= 0 ? 1 : -1) * band;
      }
      const by = hy * vh * 0.5;

      // Repel dari kursor (di bidang z objek).
      if (pointer.active) {
        const cx = (pointer.sx * vw) / 2;
        const cy = (pointer.sy * vh) / 2;
        const dx = bx + it.off.x - cx;
        const dy = by + it.off.y - cy;
        const d = Math.hypot(dx, dy) || 0.0001;
        const R = 3.2 * unit * Math.max(0.8, it.size);
        if (d < R) {
          const f = Math.pow(1 - d / R, 2) * 38;
          it.vel.x += (dx / d) * f * dt;
          it.vel.y += (dy / d) * f * dt;
        }
      }
      // Spring kembali ke posisi rumah.
      it.vel.x += -it.off.x * 14 * dt;
      it.vel.y += -it.off.y * 14 * dt;
      it.vel.multiplyScalar(Math.pow(0.0006, dt)); // damping
      it.off.x += it.vel.x * dt * 60 * 0.06 * 16;
      it.off.y += it.vel.y * dt * 60 * 0.06 * 16;

      const fy = Math.sin(t * 0.9 + it.phase) * it.floatAmp;
      const fx = Math.cos(t * 0.6 + it.phase) * it.floatAmp * 0.5;
      const rise = prog * (0.8 + (it.z + 3.5) * 0.55) * 1.6;

      it.group.position.set(bx + it.off.x + fx, by + it.off.y + fy + rise, it.z);

      // Rotasi: berputar pelan + condong ke arah kursor / dorongan.
      it.tilt.x += ((pointer.sy * 0.5 + it.vel.y * 0.4) - it.tilt.x) * Math.min(1, dt * 3);
      it.tilt.y += ((pointer.sx * 0.6 + it.vel.x * 0.4) - it.tilt.y) * Math.min(1, dt * 3);

      if (it.paper) {
        it.group.rotation.set(it.tilt.x * 0.7, it.tilt.y * 0.9 + Math.sin(t * 0.5 + it.phase) * 0.25, 0);
        // Curl: lebih kuat saat kursor dekat atau objek terdorong.
        const near = pointer.active
          ? Math.max(0, 1 - Math.hypot(bx + it.off.x - (pointer.sx * vw) / 2, by + it.off.y - (pointer.sy * vh) / 2) / (4.2 * unit))
          : 0;
        it.paper.curlTarget = 0.45 + near * 1.3 + Math.hypot(it.vel.x, it.vel.y) * 0.3;
        it.paper.curl += (it.paper.curlTarget - it.paper.curl) * Math.min(1, dt * 4);
        const pos = it.paper.geo.attributes.position as THREE.BufferAttribute;
        const a = pos.array as Float32Array;
        const base = it.paper.base;
        const c = it.paper.curl;
        for (let i = 0; i < a.length; i += 3) {
          const x = base[i];
          const y = base[i + 1];
          a[i + 2] =
            Math.sin(y * 1.1 + t * 1.2 + it.phase) * 0.09 * c +
            Math.sin(x * 1.7 - t * 0.8 + it.phase) * 0.05 * c +
            (x * x) * 0.07 * c;
        }
        pos.needsUpdate = true;
        it.paper.geo.computeVertexNormals();
      } else {
        it.mesh.rotation.x += it.spin.x * dt + it.vel.y * dt * 0.8;
        it.mesh.rotation.y += it.spin.y * dt + it.vel.x * dt * 0.8;
        it.mesh.rotation.z += it.spin.z * dt;
        it.group.rotation.set(it.tilt.x * 0.4, it.tilt.y * 0.4, 0);
      }
    }

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };

  const start = (): void => {
    if (running || reduceMotion) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
    },
    { threshold: 0 },
  ).observe(hero);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) start();
  });
  // Landing bisa disembunyikan/ditampilkan oleh router.
  new MutationObserver(() => {
    if (!landing.classList.contains("hidden")) {
      resize();
      start();
    }
  }).observe(landing, { attributes: true, attributeFilter: ["class"] });

  window.addEventListener("scroll", () => (scrollY = window.scrollY), { passive: true });

  hero.classList.add("hero-ready");

  if (reduceMotion) {
    items.forEach((it) => (it.appear = 1));
    items.forEach((it) => it.group.scale.setScalar(it.size * unit));
    items.forEach((it) => {
      const vh = visH(it.z);
      it.group.position.set(it.hx * vh * camera.aspect * 0.5, it.hy * vh * 0.5, it.z);
    });
    renderer.render(scene, camera);
  } else {
    start();
  }
}
