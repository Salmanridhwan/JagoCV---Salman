// ─────────────────────────────────────────────────────────────────────
// Katalog template dari admin → pilihan layout di aplikasi pengguna.
//
// Admin mengatur template (published / draft / arsip, token aktif atau
// nonaktif) lewat panel admin. Modul ini mengambil statusnya dari
// /backend/templates.php lalu menyembunyikan layout yang tidak tersedia
// di builder CV / Resume / Portofolio. Layout tanpa baris template
// dianggap tersedia (kompatibel dengan instalasi lama).
//
// Kunci layout WAJIB selaras dengan `src/admin/views/templateLayouts.ts`
// dan urutan kartu di design-resume.html / build-portfolio.html.
// ─────────────────────────────────────────────────────────────────────

import { getToken } from "./auth";
import { apiBase } from "./cvData";

/** Urutan kartu layout CV ATS (create-cv.html) → layout_key. */
export const CV_LAYOUT_KEYS = ["standar", "tech", "entry"] as const;

/** Urutan indeks tema Resume (design-resume.html langkah 5) → layout_key. */
export const RESUME_LAYOUT_KEYS = [
  "prisma-modern",
  "dua-kolom-klasik",
  "mode-gelap-kreatif",
  "grid-portofolio",
  "banner-korporat",
  "timeline-akademik",
] as const;

/** Urutan indeks gaya Portofolio (build-portfolio.html langkah 7) → layout_key. */
export const PORTFOLIO_LAYOUT_KEYS = [
  "bento-gelap",
  "linktree-neon",
  "standar-klasik",
  "dev-terminal",
  "editorial-serif",
  "aura-kaca",
] as const;

interface CatalogEntry {
  layout_key: string;
  name: string;
  available: boolean;
}

let catalog: Map<string, CatalogEntry> | null = null;
let loading: Promise<void> | null = null;

/** Ambil katalog (di-cache per sesi halaman; gagal → semua dianggap tersedia). */
export function loadTemplateCatalog(force = false): Promise<void> {
  if (!force && catalog) return Promise.resolve();
  if (!force && loading) return loading;

  const token = getToken();
  if (!token) return Promise.resolve(); // belum login: jangan di-cache

  loading = fetch(`${apiBase()}/templates.php`, { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => (r.ok ? r.json() : null))
    .then((json: { ok?: boolean; templates?: CatalogEntry[] } | null) => {
      const map = new Map<string, CatalogEntry>();
      for (const t of json?.templates ?? []) map.set(t.layout_key, t);
      catalog = map;
    })
    .catch(() => {
      /* gagal → pertahankan katalog lama (atau anggap semua tersedia) */
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Layout boleh dipakai? (belum ada katalog / tidak terdaftar → boleh). */
export function isLayoutAvailable(key: string): boolean {
  return catalog?.get(key)?.available ?? true;
}

/**
 * Sembunyikan kartu layout yang tidak tersedia dan beri nama dari admin.
 * `cards[i]` harus berpasangan dengan `keys[i]`.
 * Mengembalikan indeks kartu tersedia pertama (untuk pilihan awal), atau 0.
 */
export function applyCatalogToCards(cards: HTMLElement[], keys: readonly string[]): number {
  let firstAvailable = -1;
  cards.forEach((card, i) => {
    const key = keys[i];
    if (!key) return;
    const ok = isLayoutAvailable(key);
    card.classList.toggle("hidden", !ok);
    card.dataset.layoutKey = key;
    if (ok && firstAvailable < 0) firstAvailable = i;
  });
  return firstAvailable < 0 ? 0 : firstAvailable;
}

const BUILDERS: Record<string, { cards: string; keys: readonly string[]; selected: (el: HTMLElement) => boolean }> = {
  "view-create-cv": {
    cards: "#cv-layout-cards .cv-layout-card",
    keys: CV_LAYOUT_KEYS,
    selected: (el) => !!el.querySelector<HTMLInputElement>('input[type="radio"]')?.checked,
  },
  "view-design-resume": {
    cards: "#resume-theme-selector label",
    keys: RESUME_LAYOUT_KEYS,
    selected: (el) => el.classList.contains("ring-2"),
  },
  "view-build-portfolio": {
    cards: "#portfolio-step-7 .grid > label",
    keys: PORTFOLIO_LAYOUT_KEYS,
    selected: (el) => el.classList.contains("ring-2"),
  },
};

/**
 * Dipanggil saat builder dibuka: muat ulang katalog dari server, sembunyikan
 * layout yang tidak tersedia, dan pindahkan pilihan bila yang terpilih disembunyikan.
 */
export async function refreshBuilderLayouts(viewId: string): Promise<void> {
  const cfg = BUILDERS[viewId];
  if (!cfg) return;
  await loadTemplateCatalog(true);
  const root = document.getElementById(viewId);
  if (!root) return;
  const cards = Array.from(root.querySelectorAll<HTMLElement>(cfg.cards));
  if (!cards.length) return;
  const first = applyCatalogToCards(cards, cfg.keys);
  const current = cards.findIndex((c) => cfg.selected(c));
  if (current >= 0 && cards[current].classList.contains("hidden")) {
    cards[first]?.click();
  }
}
