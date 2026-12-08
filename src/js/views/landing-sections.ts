/**
 * Interaksi section landing (setelah hero):
 *   • [data-reveal]        → muncul (fade + naik) saat masuk viewport, bertahap.
 *   • [data-spot]          → cahaya radial mengikuti kursor pada kartu.
 *   • Section Portofolio   → heading terungkap kata per kata, kartu portofolio
 *                            naik lalu mengipas mengikuti progres scroll, dan
 *                            miring mengikuti kursor (gaya lusion.co).
 */

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);

import { landingScrollTo } from "./landing-nav";

let started = false;

export function initLandingSections(): void {
  if (started) return;
  const landing = document.getElementById("view-landing");
  if (!landing) return;
  started = true;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── Reveal ─────────────────────────────────────────────────────────
  const reveals = Array.from(landing.querySelectorAll<HTMLElement>("[data-reveal]"));
  if (reduce || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("is-in"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          const sibs = el.parentElement ? Array.from(el.parentElement.querySelectorAll(":scope > [data-reveal]")) : [];
          el.style.transitionDelay = `${Math.max(0, sibs.indexOf(el)) * 0.1}s`;
          el.classList.add("is-in");
          io.unobserve(el);
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    reveals.forEach((el) => io.observe(el));
  }

  // ── Spotlight kartu ────────────────────────────────────────────────
  landing.querySelectorAll<HTMLElement>("[data-spot]").forEach((el) => {
    el.addEventListener(
      "pointermove",
      (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      },
      { passive: true },
    );
  });

  initPortfolio(landing, reduce);
  initSteps(landing, reduce);
  initFooterReveal(landing, reduce);
}

function initPortfolio(landing: HTMLElement, reduce: boolean): void {
  const section = landing.querySelector<HTMLElement>("[data-portfolio-scroll]");
  const stage = section?.querySelector<HTMLElement>("[data-portfolio-stage]");
  const heading = section?.querySelector<HTMLElement>("[data-word-reveal]");
  const fades = Array.from(section?.querySelectorAll<HTMLElement>("[data-fade-by-scroll]") ?? []);
  if (!section || !stage) return;

  // Pecah heading menjadi kata.
  let words: HTMLElement[] = [];
  if (heading) {
    const text = heading.textContent?.trim() ?? "";
    heading.textContent = "";
    heading.setAttribute("aria-label", text);
    words = text.split(/\s+/).map((w, i, arr) => {
      const s = document.createElement("span");
      s.textContent = w;
      s.setAttribute("aria-hidden", "true");
      s.style.display = "inline-block";
      s.style.willChange = "opacity, transform";
      heading.appendChild(s);
      if (i < arr.length - 1) heading.appendChild(document.createTextNode(" "));
      return s;
    });
  }

  const cards = Array.from(stage.querySelectorAll<HTMLElement>("[data-pcard]")).map((el) => ({
    el,
    x: Number(el.dataset.spreadX ?? 0),
    y: Number(el.dataset.spreadY ?? 0),
    rot: Number(el.dataset.spreadRot ?? 0),
    startY: Number(el.dataset.startY ?? 20),
    front: el.hasAttribute("data-front"),
    tx: 0,
    ty: 0,
  }));

  const pointer = { x: 0, y: 0, sx: 0, sy: 0, active: false };
  stage.addEventListener(
    "pointermove",
    (e) => {
      const r = stage.getBoundingClientRect();
      pointer.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      pointer.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      pointer.active = true;
    },
    { passive: true },
  );
  stage.addEventListener("pointerleave", () => (pointer.active = false), { passive: true });

  let visible = false;
  let raf = 0;

  const render = (): void => {
    raf = 0;
    if (!visible || landing.classList.contains("hidden")) return;

    const vh = window.innerHeight;
    const rect = section.getBoundingClientRect();
    const enter = clamp(1 - rect.top / vh);
    const p = clamp(-rect.top / Math.max(1, rect.height - vh));

    // Heading: kata demi kata.
    words.forEach((w, i) => {
      const a = 0.3 + (i / words.length) * 0.5;
      const k = reduce ? 1 : clamp((enter - a) / 0.14);
      w.style.opacity = String(0.14 + 0.86 * k);
      w.style.transform = `translateY(${(1 - k) * 18}px)`;
    });
    for (const f of fades) {
      const at = Number(f.dataset.fadeAt ?? 0.78);
      const k = reduce ? 1 : clamp((enter - at) / 0.2);
      f.style.opacity = String(k);
      f.style.transform = `translateY(${(1 - k) * 20}px)`;
    }

    // Kartu: naik (0–0.35) lalu mengipas (0.25–0.8).
    const rise = reduce ? 1 : easeOut(clamp(p / 0.35 + enter * 0.0));
    const spread = reduce ? 1 : easeOut(clamp((p - 0.25) / 0.55));
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    pointer.sx += ((pointer.active ? pointer.x : 0) - pointer.sx) * 0.08;
    pointer.sy += ((pointer.active ? pointer.y : 0) - pointer.sy) * 0.08;

    cards.forEach((c, i) => {
      const appear = clamp(rise * 1.4 - i * 0.12);
      const x = (c.x / 100) * W * spread;
      const y = (c.y / 100) * H * spread + (1 - rise) * (c.startY / 100) * vh;
      const baseRot = c.rot * spread + (i - 1) * 1.5 * (1 - spread);
      const sc = (c.front ? 1.02 : 0.9 + 0.1 * (1 - spread)) * (0.86 + 0.14 * rise);
      const depth = c.front ? 1.3 : 0.8;
      const ry = pointer.sx * 9 * depth;
      const rx = -pointer.sy * 7 * depth;
      c.el.style.opacity = String(appear);
      c.el.style.zIndex = c.front ? "3" : String(1 + (i === 2 ? 1 : 0));
      c.el.style.transform =
        `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ` +
        `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotate(${baseRot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    });

    raf = requestAnimationFrame(render);
  };

  const kick = (): void => {
    if (!raf) raf = requestAnimationFrame(render);
  };

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible) kick();
    },
    { rootMargin: "80px 0px" },
  ).observe(section);

  render();
}

const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * Section "4 langkah": section tinggi dengan konten sticky. Progres scroll
 * (atau scroll horizontal / geser di atas kertas) menggerakkan langkah 1→4:
 *   • bullet yang selesai menumpuk di belakang bullet berikutnya,
 *   • teks langkah aktif bergantian,
 *   • kertas bergeser ke kiri (carousel) dan terisi sesuai langkah (--act).
 */
function initSteps(landing: HTMLElement, reduce: boolean): void {
  const section = landing.querySelector<HTMLElement>("[data-steps-scroll]");
  if (!section) return;
  const track = section.querySelector<HTMLElement>("[data-steps-track]");
  const fill = section.querySelector<HTMLElement>("[data-steps-fill]");
  const stage = section.querySelector<HTMLElement>("[data-steps-stage]");
  const bullets = Array.from(section.querySelectorAll<HTMLElement>("[data-step-bullet]"));
  const texts = Array.from(section.querySelectorAll<HTMLElement>("[data-step-text]"));
  const slides = Array.from(section.querySelectorAll<HTMLElement>("[data-step-slide]"));
  if (!track || !fill || !stage || bullets.length === 0) return;

  const N = bullets.length; // 4
  const DOT = 48;
  const GAP = 14; // jarak tumpukan bullet
  const START = 0.04;
  const SPAN = 0.92;

  const pointer = { x: 0, y: 0, sx: 0, sy: 0, active: false };
  stage.addEventListener(
    "pointermove",
    (e) => {
      const r = stage.getBoundingClientRect();
      pointer.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      pointer.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      pointer.active = true;
    },
    { passive: true },
  );
  stage.addEventListener("pointerleave", () => (pointer.active = false), { passive: true });

  // Scroll horizontal (trackpad / shift+wheel) di atas kertas → majukan langkah.
  stage.addEventListener(
    "wheel",
    (e) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      window.scrollBy(0, dx * 1.4);
    },
    { passive: false },
  );

  // Klik bullet → loncat ke langkah itu.
  const scrollToStep = (i: number): void => {
    const top = section.getBoundingClientRect().top + window.scrollY;
    const p = START + (i / (N - 1)) * SPAN;
    landingScrollTo(top + p * (section.offsetHeight - window.innerHeight) + 2);
  };
  bullets.forEach((b, i) => b.addEventListener("click", () => scrollToStep(i)));

  let visible = false;
  let raf = 0;
  let aSmooth = 0;

  const render = (): void => {
    raf = 0;
    if (!visible || landing.classList.contains("hidden")) return;

    const vh = window.innerHeight;
    const rect = section.getBoundingClientRect();
    const p = clamp(-rect.top / Math.max(1, rect.height - vh));
    const t = clamp((p - START) / SPAN) * (N - 1); // 0..3

    // a = langkah aktif (kontinu): menahan di tiap langkah, berpindah di 40% akhir.
    const k = Math.min(N - 2, Math.floor(t));
    const target = t >= N - 1 ? N - 1 : k + smooth(0.55, 1, t - k);
    aSmooth += (target - aSmooth) * (reduce ? 1 : 0.14);
    const a = aSmooth;

    // ── Bullet bertumpuk ───────────────────────────────────────────
    const W = Math.max(0, track.clientWidth - DOT);
    const home = (i: number): number => (W * i) / (N - 1);
    const pos: number[] = new Array(N).fill(0);
    pos[N - 1] = home(N - 1);
    for (let i = N - 2; i >= 0; i--) {
      const c = smooth(0, 1, a - i); // selesai → ikut ke belakang bullet berikutnya
      pos[i] = home(i) + (pos[i + 1] - GAP - home(i)) * c;
    }
    bullets.forEach((b, i) => {
      const c = smooth(0, 1, a - i);
      const sc = 1 - 0.12 * c;
      b.style.transform = `translate3d(${pos[i].toFixed(1)}px,0,0) scale(${sc.toFixed(3)})`;
      b.style.zIndex = String(10 + i);
      const state = a - i > 0.5 ? "done" : Math.abs(a - i) <= 0.5 ? "active" : "upcoming";
      if (b.dataset.state !== state) b.dataset.state = state;
    });
    // Garis progres sampai bullet aktif.
    const fillX = home(Math.floor(a)) + (home(Math.min(N - 1, Math.floor(a) + 1)) - home(Math.floor(a))) * (a - Math.floor(a));
    fill.style.width = `${(fillX / Math.max(1, W)) * 100}%`;

    // ── Teks langkah ───────────────────────────────────────────────
    texts.forEach((el, i) => {
      const d = a - i;
      const o = clamp(1 - Math.abs(d) * 2.4);
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translate3d(${(-d * 40).toFixed(1)}px,0,0)`;
    });

    // ── Kertas (carousel) ──────────────────────────────────────────
    pointer.sx += ((pointer.active ? pointer.x : 0) - pointer.sx) * 0.08;
    pointer.sy += ((pointer.active ? pointer.y : 0) - pointer.sy) * 0.08;
    const slideW = slides[0]?.offsetWidth ?? 240;
    slides.forEach((el, i) => {
      const d = i - a;
      const ad = Math.min(1.6, Math.abs(d));
      const act = clamp(1 - Math.abs(d) * 1.15);
      const x = d * slideW * 1.28;
      const sc = 1 - Math.min(1, ad) * 0.2;
      const ry = -d * 14 + pointer.sx * 8 * act;
      const rx = -pointer.sy * 6 * act;
      el.style.setProperty("--act", act.toFixed(3));
      el.style.opacity = String(clamp(1 - Math.max(0, ad - 0.2) * 0.55) * (ad > 1.55 ? 0 : 1));
      el.style.zIndex = String(10 - Math.round(ad * 3));
      el.style.transform =
        `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${(Math.sin(a * 3 + i) * 3).toFixed(1)}px, 0) ` +
        `rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    });

    raf = requestAnimationFrame(render);
  };

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(render);
    },
    { rootMargin: "100px 0px" },
  ).observe(section);

  render();
}

/**
 * Footer: saat konten di atasnya bergeser, isi footer naik dari bawah
 * (parallax) dan memudar masuk — rasanya seperti tirai yang terbuka.
 */
function initFooterReveal(landing: HTMLElement, reduce: boolean): void {
  const footer = landing.querySelector<HTMLElement>("#landing-footer");
  const inner = footer?.querySelector<HTMLElement>("[data-footer-inner]");
  const end = footer?.previousElementSibling as HTMLElement | null; // section terakhir sebelum footer
  if (!footer || !inner || !end || reduce) return;

  const mq = window.matchMedia("(min-width: 768px) and (min-height: 640px)");
  let raf = 0;
  let visible = false;
  let cur = 0;

  const tick = (): void => {
    raf = 0;
    if (!visible || landing.classList.contains("hidden")) return;
    if (!mq.matches) {
      inner.style.transform = "";
      inner.style.opacity = "";
      return;
    }
    const vh = window.innerHeight;
    const h = Math.max(1, footer.offsetHeight);
    // Bagian footer yang sudah terbuka (0..1).
    const r = clamp((vh - end.getBoundingClientRect().bottom) / h);
    cur += (r - cur) * 0.12;
    inner.style.transform = `translate3d(0, ${((1 - cur) * -h * 0.28).toFixed(1)}px, 0)`;
    inner.style.opacity = String(0.25 + 0.75 * clamp(cur * 1.4));
    raf = requestAnimationFrame(tick);
  };

  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(tick);
    },
    { rootMargin: "0px 0px 0px 0px" },
  ).observe(end);
  // Footer terlihat meski #landing-end sudah di luar layar → pantau juga footer.
  new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) visible = true;
      if (visible && !raf) raf = requestAnimationFrame(tick);
    },
    { threshold: 0 },
  ).observe(footer);
}
