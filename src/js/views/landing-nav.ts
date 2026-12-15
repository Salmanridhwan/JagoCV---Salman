/**
 * Navigasi & scroll landing page (gaya lusion.co):
 *   • Smooth scroll (Lenis) — hanya aktif saat landing tampil, supaya tidak
 *     mengganggu scroll di dashboard/aplikasi.
 *   • Header transparan di atas hero → solid setelah hero terlewati.
 *   • Menu overlay layar penuh (tombol Menu).
 *   • Link `[data-scroll-to]` menggulir halus ke section.
 */
import Lenis from "lenis";

let lenis: Lenis | null = null;
let rafId = 0;

/** Scroll halus ke posisi Y (memakai Lenis bila aktif). */
export function landingScrollTo(y: number): void {
  if (lenis) lenis.scrollTo(y, { duration: 1.2, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else window.scrollTo({ top: y, behavior: "smooth" });
}

export function initLandingNav(): void {
  const landing = document.getElementById("view-landing");
  const header = document.getElementById("landing-header");
  const hero = document.getElementById("hero");
  const menu = document.getElementById("landing-menu");
  const menuBtn = document.getElementById("landing-menu-btn");
  if (!landing || !header || !hero || !menu || !menuBtn) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let menuOpen = false;

  // ── Lenis ──────────────────────────────────────────────────────────
  const startLenis = (): void => {
    if (lenis || reduceMotion) return;
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true });
    const loop = (time: number): void => {
      lenis?.raf(time);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    if (menuOpen) lenis.stop();
  };
  const stopLenis = (): void => {
    if (!lenis) return;
    cancelAnimationFrame(rafId);
    lenis.destroy();
    lenis = null;
  };
  const syncLenis = (): void => (landing.classList.contains("hidden") ? stopLenis() : startLenis());
  new MutationObserver(syncLenis).observe(landing, { attributes: true, attributeFilter: ["class"] });
  syncLenis();

  // ── Header solid setelah hero ──────────────────────────────────────
  const updateHeader = (): void => {
    const solid = !menuOpen && window.scrollY > hero.offsetHeight - 90;
    header.dataset.solid = String(solid);
  };
  window.addEventListener("scroll", updateHeader, { passive: true });
  window.addEventListener("resize", updateHeader, { passive: true });
  updateHeader();

  // ── Menu overlay ───────────────────────────────────────────────────
  const bars = menuBtn.querySelectorAll<HTMLElement>("[data-menu-bar]");
  const label = menuBtn.querySelector<HTMLElement>("[data-menu-label]");

  const setMenu = (open: boolean): void => {
    menuOpen = open;
    menu.classList.toggle("is-open", open);
    menu.style.clipPath = open ? "inset(0 0 0 0)" : "inset(0 0 100% 0)";
    menu.setAttribute("aria-hidden", String(!open));
    if (open) menu.removeAttribute("inert");
    else menu.setAttribute("inert", "");
    menuBtn.setAttribute("aria-expanded", String(open));
    if (label) label.textContent = open ? "Tutup" : "Menu";
    if (bars[0]) bars[0].style.transform = open ? "translateY(5px) rotate(45deg)" : "";
    if (bars[1]) bars[1].style.transform = open ? "translateY(-5px) rotate(-45deg)" : "";
    if (open) lenis?.stop();
    else lenis?.start();
    updateHeader();
  };

  menuBtn.addEventListener("click", () => setMenu(!menuOpen));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuOpen) setMenu(false);
  });
  menu.querySelectorAll<HTMLElement>("#btn-menu-login").forEach((b) => b.addEventListener("click", () => setMenu(false)));

  // ── Anchor smooth scroll ───────────────────────────────────────────
  landing.querySelectorAll<HTMLAnchorElement>("[data-scroll-to]").forEach((a) => {
    a.addEventListener("click", (e) => {
      const sel = a.dataset.scrollTo;
      const target = sel ? document.querySelector<HTMLElement>(sel) : null;
      if (!target) return;
      e.preventDefault();
      const wasOpen = menuOpen;
      if (wasOpen) setMenu(false);
      const go = (): void => {
        const y = sel === "#hero" ? 0 : target.getBoundingClientRect().top + window.scrollY - 70;
        if (lenis) lenis.scrollTo(y, { duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 4) });
        else window.scrollTo({ top: y, behavior: "smooth" });
      };
      // Tunggu overlay menutup agar scroll terlihat.
      if (wasOpen) window.setTimeout(go, 450);
      else go();
    });
  });
}
