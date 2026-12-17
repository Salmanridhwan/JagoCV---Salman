// ─────────────────────────────────────────────────────────────────────
// Portofolio Web: baca form → pratinjau live → simpan ke MySQL
// (backend/cv.php?type=portfolio) → render hasil → buka/edit/duplikat.
// ─────────────────────────────────────────────────────────────────────

import { getToken } from "./auth";
import { showToast } from "./toast";
import { spendPointForGenerate } from "./points";
import { PORTFOLIO_LAYOUT_KEYS } from "./templateCatalog";
import { hideAllViews, showView } from "../views/router";
import { escapeHtml, apiBase } from "./cvData";
import { Repeatable, type Entry } from "./repeatable";

export interface PfProj { name: string; url: string; desc: string; img?: string }
export interface PfExp { company: string; position: string; start: string; end: string; current: boolean; desc: string }
export interface PfEdu { institution: string; degree: string; start: string; end: string }

export interface PortfolioData {
  full_name: string;
  target_role: string;
  slug: string;
  location: string;
  emoji: string;
  bio: string;
  about: string;
  links: { title: string; url: string }[];
  projects: PfProj[];
  experiences: PfExp[];
  education: PfEdu[];
  skills: string[];
  accent: string;
  font: string;
  layout: number;
  avatar: string | null;
  banner: string | null;
}

const TEXT_FIELDS = [
  "slug", "location", "emoji", "bio", "about", 
] as const;

const LAYOUT_COUNT = 6; // Bento Gelap, Linktree Neon, Standar Klasik, Dev Terminal, Editorial Serif, Aura Kaca
const FONTS: Record<string, string> = {
  modern: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  elegant: "Georgia, 'Playfair Display', 'Times New Roman', serif",
  tech: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  playful: "'Trebuchet MS', 'Comic Sans MS', 'Segoe UI Rounded', system-ui, sans-serif",
};

const projList = new Repeatable({ stepId: "portfolio-step-3", attr: "data-pf", prefix: "proj_", emptyText: "Belum ada proyek. Klik \"Tambah Proyek\" untuk menambah.", onChange: () => updatePortfolioLivePreview() });
const expList = new Repeatable({ stepId: "portfolio-step-4", attr: "data-pf", prefix: "exp_", emptyText: "Belum ada pengalaman. Klik \"Tambah Peran\" untuk menambah.", onChange: () => updatePortfolioLivePreview() });
const linkList = new Repeatable({ stepId: "portfolio-step-2", attr: "data-pf", prefix: "link_", emptyText: "Belum ada tautan. Klik \"Tambah Tautan\" untuk menambah.", onChange: () => updatePortfolioLivePreview() });
const eduList = new Repeatable({ stepId: "portfolio-step-5", attr: "data-pf", prefix: "edu_", emptyText: "Belum ada pendidikan. Klik \"Tambah Pendidikan\" untuk menambah.", onChange: () => updatePortfolioLivePreview() });
const REPEAT_PREFIX = /^(exp|edu|proj|link)_/;
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Portofolio lama menyimpan satu entri sebagai field datar. */
function normalizePortfolio(raw: PortfolioData): PortfolioData {
  const d = raw as unknown as Record<string, unknown>;
  const f = (k: string): string => str(d[k]);
  if (!Array.isArray(d.projects)) d.projects = f("proj_name") ? [{ name: f("proj_name"), url: f("proj_url"), desc: f("proj_desc") }] : [];
  if (!Array.isArray(d.experiences))
    d.experiences = f("exp_company") || f("exp_position")
      ? [{ company: f("exp_company"), position: f("exp_position"), start: f("exp_start"), end: f("exp_end"), current: /sekarang/i.test(f("exp_end")), desc: f("exp_desc") }]
      : [];
  if (!Array.isArray(d.education))
    d.education = f("edu_institution") || f("edu_degree")
      ? [{ institution: f("edu_institution"), degree: f("edu_degree"), start: f("edu_start"), end: f("edu_end") }]
      : [];
  if (!Array.isArray(d.links)) {
    d.links = [1, 2]
      .map((n) => ({ title: f(`l${n}_title`), url: f(`l${n}_url`) }))
      .filter((l) => l.title || l.url);
  }
  if (!Array.isArray(d.skills)) d.skills = [];
  return d as unknown as PortfolioData;
}

let accent = "#3b82f6";
let layout = 0;
let avatarUrl: string | null = null;
let bannerUrl: string | null = null;

function fields(): HTMLInputElement[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>("#view-build-portfolio [data-pf]"));
}
function field(k: string): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(`#view-build-portfolio [data-pf="${k}"]`);
}

// ── Form ↔ data ──────────────────────────────────────────────────────

export function collectPortfolioForm(): PortfolioData {
  const get = (k: string): string => (field(k)?.value ?? "").trim();
  const [namePart, ...roleParts] = get("headline").split("|");
  const d = {
    full_name: (namePart ?? "").trim(),
    target_role: roleParts.join("|").trim(),
    skills: get("skills").split(/[,\n]/).map((x) => x.trim()).filter(Boolean),
    links: linkList.collect().map((e) => ({ title: str(e.title), url: str(e.url) })),
    projects: projList.collect().map((e) => ({ name: str(e.name), url: str(e.url), desc: str(e.desc), img: str(e.img) })),
    experiences: expList.collect().map((e) => ({ company: str(e.company), position: str(e.position), start: str(e.start), end: e.current ? "" : str(e.end), current: !!e.current, desc: str(e.desc) })),
    education: eduList.collect().map((e) => ({ institution: str(e.institution), degree: str(e.degree), start: str(e.start), end: str(e.end) })),
    accent,
    layout,
    font: get("font") || "modern",
    avatar: avatarUrl,
    banner: bannerUrl,
  } as PortfolioData;
  TEXT_FIELDS.forEach((k) => ((d as unknown as Record<string, string>)[k] = get(k)));
  d.slug = d.slug.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return d;
}

export function clearPortfolioForm(): void {
  linkList.reset();
  projList.reset();
  expList.reset();
  eduList.reset();
  fields().forEach((el) => {
    if (el.type === "file" || REPEAT_PREFIX.test(el.dataset.pf ?? "")) return;
    if (el.tagName === "SELECT") (el as unknown as HTMLSelectElement).selectedIndex = 0;
    else el.value = "";
  });
  avatarUrl = bannerUrl = null;
  setImagePreview("avatar", null);
  setImagePreview("banner", null);
  setAccent("#3b82f6");
  setLayout(0);
  updatePortfolioLivePreview();
}

export function fillPortfolioForm(raw: PortfolioData): void {
  const d = normalizePortfolio(raw);
  fields().forEach((el) => {
    const k = el.dataset.pf ?? "";
    if (el.type === "file" || REPEAT_PREFIX.test(k)) return;
    if (k === "headline") el.value = [d.full_name, d.target_role].filter(Boolean).join(" | ");
    else if (k === "skills") el.value = (d.skills ?? []).join(", ");
    else el.value = String((d as unknown as Record<string, unknown>)[k] ?? "");
  });
  linkList.fill(d.links as unknown as Entry[]);
  projList.fill(d.projects as unknown as Entry[]);
  expList.fill(d.experiences as unknown as Entry[]);
  eduList.fill(d.education as unknown as Entry[]);
  avatarUrl = d.avatar ?? null;
  bannerUrl = d.banner ?? null;
  setImagePreview("avatar", avatarUrl);
  setImagePreview("banner", bannerUrl);
  setAccent(d.accent || "#3b82f6");
  setLayout(Number.isInteger(d.layout) ? d.layout : 0);
  updatePortfolioLivePreview();
}

// ── Gambar ───────────────────────────────────────────────────────────

function setImagePreview(key: "avatar" | "banner", url: string | null): void {
  const label = field(key)?.closest("label");
  if (!label) return;
  let img = label.querySelector<HTMLImageElement>("img.pf-img");
  if (!url) {
    img?.remove();
    return;
  }
  if (!img) {
    img = document.createElement("img");
    img.className =
      "pf-img absolute inset-0 w-full h-full object-cover pointer-events-none " +
      (key === "avatar" ? "rounded-full" : "rounded-2xl");
    label.appendChild(img);
  }
  img.src = url;
}

function shrink(file: File, w: number, h: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error("read"));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("img"));
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        if (!ctx) return reject(new Error("ctx"));
        const r = Math.max(w / img.width, h / img.height);
        const dw = img.width * r;
        const dh = img.height * r;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });
}

// ── Aksen & layout (kontrol visual) ──────────────────────────────────

function accentButtons(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#view-build-portfolio [data-accent]"));
}
function setAccent(c: string): void {
  accent = c;
  accentButtons().forEach((b) => {
    const on = b.dataset.accent === c;
    b.classList.toggle("ring-2", on);
    b.classList.toggle("ring-offset-2", on);
    b.classList.toggle("ring-cyan-500", on);
  });
}
function layoutLabels(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#portfolio-step-7 .grid > label"));
}
function setLayout(i: number): void {
  layout = Math.max(0, Math.min(LAYOUT_COUNT - 1, i));
  layoutLabels().forEach((l, idx) => {
    l.classList.toggle("ring-2", idx === layout);
    l.classList.toggle("ring-cyan-500", idx === layout);
  });
}

// ── Render halaman portofolio ────────────────────────────────────────

interface Theme {
  bg: string;
  text: string;
  muted: string;
  card: string;
  border: string;
  radius: string;
  font: string;
  head: string;
  prefix?: string;
}

function themeFor(d: PortfolioData): Theme {
  const f = FONTS[d.font] ?? FONTS.modern;
  const a = d.accent;
  switch (d.layout) {
    case 1:
      return { bg: `radial-gradient(circle at 50% 0%, ${a}44, #07070f 60%)`, text: "#f8fafc", muted: "#a1a1aa", card: "rgba(255,255,255,.04)", border: `${a}88`, radius: "9999px", font: f, head: f };
    case 2:
      return { bg: "#f8fafc", text: "#0f172a", muted: "#64748b", card: "#ffffff", border: "#e2e8f0", radius: "16px", font: f, head: f };
    case 3:
      return { bg: "#000000", text: "#d1fae5", muted: "#6ee7b7aa", card: "#03130c", border: `${a}66`, radius: "4px", font: FONTS.tech, head: FONTS.tech, prefix: "$ " };
    case 4:
      return { bg: "#faf7f2", text: "#1c1917", muted: "#78716c", card: "transparent", border: "#d6d3d1", radius: "0", font: FONTS.elegant, head: FONTS.elegant };
    case 5:
      return { bg: `linear-gradient(160deg, ${a}, #7c3aed 60%, #0ea5e9)`, text: "#ffffff", muted: "rgba(255,255,255,.8)", card: "rgba(255,255,255,.16)", border: "rgba(255,255,255,.35)", radius: "22px", font: f, head: f };
    default:
      return { bg: "#0b1120", text: "#e2e8f0", muted: "#94a3b8", card: "#111a2e", border: "#1f2a44", radius: "20px", font: f, head: f };
  }
}

function toUrl(u: string): string {
  if (!u) return "#";
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

export type PortfolioMode = "mobile" | "desktop";

export function renderPortfolio(raw: PortfolioData, el: HTMLElement | null, mode: PortfolioMode = "mobile"): void {
  if (!el) return;
  const wide = mode === "desktop";
  const d = normalizePortfolio(raw);
  const e = escapeHtml;
  const t = themeFor(d);
  const a = d.accent;
  const bento = d.layout === 0;
  const sq = d.layout === 4 ? "4px" : "9999px";

  const card = (inner: string, half = false): string =>
    `<div style="grid-column:span ${wide ? (half ? 3 : 6) : 2};background:${t.card};border:1px solid ${t.border};border-radius:${t.radius === "9999px" ? "20px" : t.radius};padding:16px;${d.layout === 5 ? "backdrop-filter:blur(12px);" : ""}${d.layout === 4 ? "border-width:0 0 1px 0;padding:14px 0;" : ""}">${inner}</div>`;
  const h = (label: string): string =>
    `<div style="font-family:${t.head};font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:${d.layout === 5 ? "#fff" : a};margin-bottom:8px">${t.prefix ?? ""}${label}</div>`;

  const avatar = d.avatar
    ? `<img src="${d.avatar}" alt="" style="width:92px;height:92px;border-radius:${sq};object-fit:cover;border:3px solid ${a}"/>`
    : `<div style="width:92px;height:92px;border-radius:${sq};background:${a}33;border:3px solid ${a};display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:800;color:${a}">${e((d.full_name[0] ?? "?").toUpperCase())}</div>`;

  const banner = d.banner
    ? `<div style="height:110px;margin:-36px -20px 0;background:url(${d.banner}) center/cover"></div>`
    : "";

  const header = wide
    ? `${d.banner ? `<div style="height:200px;border-radius:16px;margin-bottom:28px;background:url(${d.banner}) center/cover"></div>` : ""}<div style="display:flex;align-items:center;gap:28px;margin-bottom:28px">
    <div style="flex-shrink:0">${avatar}</div>
    <div style="min-width:0">
      <h1 style="font-family:${t.head};font-size:40px;font-weight:800;margin:0 0 4px;line-height:1.1">${e(d.full_name || "Nama Anda")} ${e(d.emoji)}</h1>
      ${d.target_role ? `<p style="color:${d.layout === 5 ? "#fff" : a};font-weight:600;font-size:17px;margin:0">${e(d.target_role)}</p>` : ""}
      ${d.location ? `<p style="color:${t.muted};font-size:14px;margin:6px 0 0">📍 ${e(d.location)}</p>` : ""}
      ${d.bio ? `<p style="color:${t.muted};font-size:16px;margin:12px 0 0;line-height:1.6;max-width:640px">${e(d.bio)}</p>` : ""}
    </div>
  </div>`
    : `<div style="text-align:${d.layout === 4 ? "left" : "center"};margin-bottom:20px">
    ${banner}
    <div style="display:flex;justify-content:${d.layout === 4 ? "flex-start" : "center"};${d.banner ? "margin-top:-46px;position:relative;" : ""}">${avatar}</div>
    <h1 style="font-family:${t.head};font-size:${d.layout === 4 ? "30px" : "22px"};font-weight:800;margin:12px 0 2px;line-height:1.15">${e(d.full_name || "Nama Anda")} ${e(d.emoji)}</h1>
    ${d.target_role ? `<p style="color:${d.layout === 5 ? "#fff" : a};font-weight:600;font-size:13px;margin:0">${e(d.target_role)}</p>` : ""}
    ${d.location ? `<p style="color:${t.muted};font-size:12px;margin:4px 0 0">📍 ${e(d.location)}</p>` : ""}
    ${d.bio ? `<p style="color:${t.muted};font-size:13px;margin:10px 0 0;line-height:1.5">${e(d.bio)}</p>` : ""}
  </div>`;

  const pill = d.layout === 1;
  const links = d.links
    .filter((l) => l.title || l.url)
    .map(
      ({ title, url }) =>
        `<a href="${e(toUrl(url))}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;text-decoration:none;color:${d.layout === 3 ? a : t.text};font-weight:700;font-size:13px;padding:12px 16px;margin-bottom:10px;border-radius:${pill ? "9999px" : t.radius};border:1px solid ${pill ? a : t.border};background:${pill ? `${a}22` : t.card};${pill ? `box-shadow:0 0 18px ${a}66;` : ""}">${t.prefix ? "&gt; " : ""}${e(title || url)}</a>`,
    )
    .join("");

  const blocks: string[] = [];
  /** Judul bagian: di desktop jadi baris sendiri, di ponsel menempel di kartu pertama. */
  const sect = (label: string, i: number): string => {
    if (i !== 0) return "";
    if (wide) {
      blocks.push(`<div style="grid-column:span 6;margin-top:10px">${h(label)}</div>`);
      return "";
    }
    return h(label);
  };
  if (links) blocks.push(wide ? `<div style="grid-column:span 6;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 12px">${links}</div>` : `<div style="grid-column:span 2">${links}</div>`);
  if (d.about)
    blocks.push(card(`${h("Tentang")}<p style="font-size:13px;line-height:1.6;margin:0;white-space:pre-line">${e(d.about)}</p>`));
  d.projects.forEach((x, i) => {
    const title = x.url
      ? `<a href="${e(toUrl(x.url))}" target="_blank" rel="noopener noreferrer" style="color:inherit">${e(x.name)} ↗</a>`
      : e(x.name);
    blocks.push(
      card(
        `${sect("Proyek", i)}${x.img ? `<img src="${e(x.img)}" alt="" style="width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px;margin:0 0 10px;display:block"/>` : ""}<p style="font-weight:700;margin:0 0 4px">${title}</p>${x.desc ? `<p style="font-size:12.5px;color:${t.muted};margin:0;line-height:1.5">${e(x.desc)}</p>` : ""}`,
        d.projects.length > 1,
      ),
    );
  });
  d.experiences.forEach((x, i) => {
    const sub = [x.position ? x.company : "", [x.start, x.current ? "Sekarang" : x.end].filter(Boolean).join(" - ")]
      .filter(Boolean)
      .join(" • ");
    blocks.push(
      card(
        `${sect("Pengalaman", i)}<p style="font-weight:700;margin:0">${e(x.position || x.company)}</p><p style="font-size:12px;color:${t.muted};margin:2px 0 6px">${e(sub)}</p>${x.desc ? `<p style="font-size:12.5px;margin:0;line-height:1.5">${e(x.desc)}</p>` : ""}`,
        d.experiences.length > 1,
      ),
    );
  });
  d.education.forEach((x, i) => {
    const sub = [x.institution ? x.degree : "", [x.start, x.end].filter(Boolean).join(" - ")]
      .filter(Boolean)
      .join(" • ");
    blocks.push(
      card(
        `${sect("Pendidikan", i)}<p style="font-weight:700;margin:0">${e(x.institution || x.degree)}</p><p style="font-size:12px;color:${t.muted};margin:2px 0 0">${e(sub)}</p>`,
        d.education.length > 1,
      ),
    );
  });
  if (d.skills.length) {
    const chipR = d.layout === 3 || d.layout === 4 ? "2px" : "9999px";
    const chips = d.skills
      .map(
        (s) =>
          `<span style="font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:${chipR};background:${a}26;color:${d.layout === 2 ? a : t.text};border:1px solid ${a}55">${e(s)}</span>`,
      )
      .join("");
    blocks.push(card(`${h("Keahlian")}<div style="display:flex;flex-wrap:wrap;gap:6px">${chips}</div>`));
  }

  el.className = wide
    ? "w-full max-w-[1180px] mx-auto min-h-[80vh] relative shadow-2xl rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
    : "max-w-[400px] mx-auto min-h-[80vh] relative shadow-2xl rounded-[3rem] border-[8px] border-slate-200 dark:border-slate-800 overflow-hidden";
  el.style.cssText = "";
  const gap = bento ? "12px" : "14px";
  el.innerHTML = `<div style="background:${t.bg};color:${t.text};font-family:${t.font};min-height:80vh;padding:${wide ? "64px 56px 40px" : "36px 20px 28px"};font-size:14px">
    ${wide ? `<div style="max-width:1040px;margin:0 auto">` : ""}${header}
    <div style="display:grid;grid-template-columns:${wide ? "repeat(6,1fr)" : "1fr 1fr"};gap:${gap}">${blocks.join("")}</div>
    <p style="text-align:center;font-size:10px;color:${t.muted};margin-top:24px">Dibuat dengan jagoCV${d.slug ? ` • ${e(d.slug)}` : ""}</p>${wide ? "</div>" : ""}
  </div>`;
}

/** Pratinjau live di mockup ponsel (kolom kanan builder). */
export function updatePortfolioLivePreview(): void {
  const box = document.getElementById("portfolio-live-box");
  const inner = document.getElementById("portfolio-live-inner");
  if (!box || !inner) return;
  const d = collectPortfolioForm();
  const empty = !d.full_name && !d.about && !d.projects.length && !d.experiences.length && !d.skills.length;
  if (!d.full_name) d.full_name = "Nama Anda";
  if (!d.target_role) d.target_role = "Peran profesional";
  if (empty) {
    d.bio = "Slogan singkat Anda tampil di sini.";
    d.links = [{ title: "Tautan pertama", url: "" }];
    d.about = "Cerita singkat tentang Anda.";
    d.skills = ["Keahlian 1", "Keahlian 2"];
  }
  renderPortfolio(d, inner);
  inner.className = "";
  const scale = box.clientWidth / 380;
  inner.style.cssText = `position:absolute;top:0;left:0;width:380px;transform-origin:top left;transform:scale(${scale})`;
  const first = inner.firstElementChild as HTMLElement | null;
  if (first) first.style.minHeight = `${box.clientHeight / scale}px`;
  inner.querySelectorAll<HTMLElement>("a").forEach((l) => (l.style.pointerEvents = "none"));
}

// ── Simpan / daftar via backend ──────────────────────────────────────

function headers(): Record<string, string> {
  return { "Content-Type": "application/json", Authorization: `Bearer ${getToken() ?? ""}` };
}

/** Portofolio yang tampil di halaman hasil + id dokumennya di server (untuk asisten AI). */
let currentPortfolio: PortfolioData | null = null;
let currentPortfolioDocId: number | null = null;
export const getCurrentPortfolio = (): PortfolioData | null => currentPortfolio;
export const getCurrentPortfolioDocId = (): number | null => currentPortfolioDocId;
let resultMode: PortfolioMode = "mobile";

/** Tautan publik portofolio: dibuka siapa saja tanpa login. */
export function publicPortfolioUrl(slug: string): string {
  return `${location.origin}/?p=${encodeURIComponent(slug)}`;
}

function paintResult(): void {
  const d = currentPortfolio;
  renderPortfolio(d ?? ({} as PortfolioData), document.getElementById("portfolio-document-container"), resultMode);
  const on = "p-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white shadow transition-colors";
  const off = "p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-white/5 dark:hover:text-white transition-colors";
  const m = document.getElementById("btn-view-mobile");
  const dk = document.getElementById("btn-view-desktop");
  if (m) m.className = resultMode === "mobile" ? on : off;
  if (dk) dk.className = resultMode === "desktop" ? on : off;
  const link = document.getElementById("portfolio-link-text");
  if (link) link.textContent = d?.slug ? publicPortfolioUrl(d.slug).replace(/^https?:\/\//, "") : "Isi tautan kustom dulu";
}

export function showPortfolioResult(d: PortfolioData): void {
  currentPortfolio = d;
  paintResult();
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

function bindResultActions(): void {
  document.getElementById("btn-view-mobile")?.addEventListener("click", () => {
    resultMode = "mobile";
    paintResult();
  });
  document.getElementById("btn-view-desktop")?.addEventListener("click", () => {
    resultMode = "desktop";
    paintResult();
  });
  document.getElementById("btn-copy-portfolio-link")?.addEventListener("click", async () => {
    const slug = currentPortfolio?.slug;
    if (!slug) return showToast("Portofolio ini belum punya tautan kustom.");
    const url = publicPortfolioUrl(slug);
    showToast((await copyText(url)) ? "Tautan portofolio disalin ✅" : `Salin manual: ${url}`);
  });
  document.getElementById("btn-open-portfolio-site")?.addEventListener("click", () => {
    const slug = currentPortfolio?.slug;
    if (!slug) return showToast("Portofolio ini belum punya tautan kustom.");
    window.open(publicPortfolioUrl(slug), "_blank", "noopener");
  });
}

// ── Halaman publik: /?p=<slug> ───────────────────────────────────────

/** Bila URL berisi ?p=slug, tampilkan portofolio itu saja (tanpa login) dan hentikan boot aplikasi. */
export function initPublicPortfolio(): boolean {
  const slug = new URLSearchParams(location.search).get("p");
  if (!slug) return false;
  document.body.innerHTML = '<div id="public-pf" class="min-h-screen bg-slate-950"></div>';
  const host = document.getElementById("public-pf") as HTMLElement;
  host.innerHTML = '<p style="color:#94a3b8;text-align:center;padding:48px;font-family:system-ui">Memuat portofolio…</p>';
  void (async () => {
    let d: PortfolioData | null = null;
    try {
      const res = await fetch(`${apiBase()}/portfolio_public.php?slug=${encodeURIComponent(slug)}`);
      const json = await res.json().catch(() => null);
      if (json?.ok && json.payload) d = normalizePortfolio(json.payload as PortfolioData);
    } catch {
      /* jatuh ke pesan galat */
    }
    if (!d) {
      host.innerHTML = '<div style="color:#e2e8f0;text-align:center;padding:96px 24px;font-family:system-ui"><h1 style="font-size:28px;font-weight:800;margin:0 0 8px">Portofolio tidak ditemukan</h1><p style="color:#94a3b8;margin:0">Tautan ini belum dipakai atau sudah dihapus.</p></div>';
      return;
    }
    document.title = `${d.full_name || "Portofolio"}${d.target_role ? ` — ${d.target_role}` : ""}`;
    const draw = (): void => {
      const wide = window.innerWidth >= 768;
      renderPortfolio(d as PortfolioData, host, wide ? "desktop" : "mobile");
      host.className = wide
        ? "w-full min-h-screen"
        : "w-full min-h-screen";
      host.style.cssText = "";
      host.querySelector<HTMLElement>(":scope > div")?.style.setProperty("min-height", "100vh");
    };
    draw();
    let last = window.innerWidth >= 768;
    window.addEventListener("resize", () => {
      const now = window.innerWidth >= 768;
      if (now !== last) {
        last = now;
        draw();
      }
    });
  })();
  return true;
}

async function post(d: PortfolioData): Promise<{ ok: boolean; code?: string; message?: string }> {
  if (!getToken()) return { ok: false, message: "Sesi berakhir. Silakan login ulang." };
  try {
    const res = await fetch(`${apiBase()}/cv.php?type=portfolio`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(d),
    });
    const json = await res.json().catch(() => null);
    if (json?.ok) currentPortfolioDocId = json.document?.id ?? null;
    return { ok: !!json?.ok, code: json?.document?.doc_code, message: json?.message };
  } catch {
    return { ok: false, message: "Server tidak terjangkau." };
  }
}

async function fetchPortfolio(id: number): Promise<PortfolioData | null> {
  try {
    const res = await fetch(`${apiBase()}/cv.php?id=${id}`, { headers: headers() });
    const json = await res.json().catch(() => null);
    if (!json?.ok || !json.payload) {
      showToast(json?.message ?? "Detail portofolio tidak ditemukan.");
      return null;
    }
    return normalizePortfolio(json.payload as PortfolioData);
  } catch {
    showToast("Server tidak terjangkau.");
    return null;
  }
}

export async function duplicatePortfolioDocument(id: number): Promise<boolean> {
  const d = await fetchPortfolio(id);
  if (!d) return false;
  d.full_name = `${d.full_name} (salinan)`;
  const r = await post(d);
  if (!r.ok) showToast(r.message ?? "Gagal menduplikasi dokumen.");
  return r.ok;
}

function showResult(): void {
  hideAllViews();
  showView(document.getElementById("view-portfolio-result"));
}

export async function openPortfolioDocument(id: number): Promise<void> {
  const d = await fetchPortfolio(id);
  if (!d) return;
  currentPortfolioDocId = id;
  showPortfolioResult(d);
  showResult();
}

export async function editPortfolioDocument(id: number): Promise<void> {
  const d = await fetchPortfolio(id);
  if (!d) return;
  clearPortfolioForm();
  fillPortfolioForm(d);
  hideAllViews();
  showView(document.getElementById("view-build-portfolio"));
  (window as any).goToPortfolioStep?.(1);
  showToast("Portofolio dimuat ke form. Ubah lalu publikasikan lagi untuk menyimpan sebagai portofolio baru.");
}

// ── Alur generate ────────────────────────────────────────────────────

export async function generatePortfolioFromForm(): Promise<void> {
  const d = collectPortfolioForm();
  if (!d.full_name) {
    showToast('Isi "Judul Profil / Peran" (Step 1), contoh: John Doe | Developer.');
    (window as any).goToPortfolioStep?.(1);
    field("headline")?.focus();
    return;
  }
  if (!d.slug) {
    showToast("Tautan kustom wajib diisi (Step 1).");
    (window as any).goToPortfolioStep?.(1);
    field("slug")?.focus();
    return;
  }
  try {
    const res = await fetch(`${apiBase()}/cv.php?slugcheck=${encodeURIComponent(d.slug)}`, { headers: headers() });
    const json = await res.json().catch(() => null);
    if (json?.taken) {
      showToast(`Tautan "${d.slug}" sudah dipakai akun lain. Ganti dengan yang lain (Step 1).`);
      (window as any).goToPortfolioStep?.(1);
      field("slug")?.focus();
      return;
    }
  } catch {
    /* lanjut; server akan memvalidasi lagi saat menyimpan */
  }
  const allowed = await spendPointForGenerate(PORTFOLIO_LAYOUT_KEYS[layout]);
  if (!allowed) return;

  currentPortfolioDocId = null;
  const r = await post(d);
  showPortfolioResult(d);
  showResult();
  if (r.ok) {
    window.dispatchEvent(new Event("jagocv:docs-changed"));
    showToast(`Portofolio tersimpan sebagai ${r.code ?? "dokumen baru"} di akun Anda ✅`);
  } else {
    showToast(r.message ?? "Portofolio ditampilkan, tetapi gagal disimpan ke server.");
  }
}

export function bindPortfolioFormEvents(): void {
  bindResultActions();
  // "Buat Portofolio" dari dashboard selalu mulai dari form kosong di langkah 1.
  document.getElementById("btn-build-portfolio")?.addEventListener("click", () => {
    clearPortfolioForm();
    currentPortfolio = null;
    currentPortfolioDocId = null;
    (window as any).goToPortfolioStep?.(1);
  });
  linkList.init();
  projList.init();
  expList.init();
  eduList.init();
  const view = document.getElementById("view-build-portfolio");
  view?.addEventListener("input", updatePortfolioLivePreview);
  view?.addEventListener("change", updatePortfolioLivePreview);

  field("avatar")?.addEventListener("change", async (ev) => {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      avatarUrl = await shrink(f, 300, 300);
      setImagePreview("avatar", avatarUrl);
      updatePortfolioLivePreview();
    } catch {
      showToast("Foto tidak dapat dibaca.");
    }
  });
  field("banner")?.addEventListener("change", async (ev) => {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      bannerUrl = await shrink(f, 1200, 360);
      setImagePreview("banner", bannerUrl);
      updatePortfolioLivePreview();
    } catch {
      showToast("Gambar tidak dapat dibaca.");
    }
  });

  accentButtons().forEach((b) =>
    b.addEventListener("click", () => {
      setAccent(b.dataset.accent ?? "#3b82f6");
      updatePortfolioLivePreview();
    }),
  );
  layoutLabels().forEach((l, i) =>
    l.addEventListener("click", () => {
      setLayout(i);
      updatePortfolioLivePreview();
    }),
  );
  setAccent("#3b82f6");
  setLayout(0);

  const box = document.getElementById("portfolio-live-box");
  if (box && "ResizeObserver" in window) new ResizeObserver(updatePortfolioLivePreview).observe(box);
  updatePortfolioLivePreview();

  document.getElementById("btn-generate-portfolio")?.addEventListener("click", (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    if (btn.disabled) return;
    btn.disabled = true;
    void generatePortfolioFromForm().finally(() => (btn.disabled = false));
  });
  document.getElementById("btn-result-to-dashboard-portfolio")?.addEventListener("click", () => {
    hideAllViews();
    showView(document.getElementById("view-dashboard"));
  });
}
