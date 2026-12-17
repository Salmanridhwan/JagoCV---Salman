// ─────────────────────────────────────────────────────────────────────
// Resume Visual: baca form → simpan ke MySQL (backend/cv.php?type=resume)
// → render hasil → buka/edit/unduh dari dashboard.
// ─────────────────────────────────────────────────────────────────────

import { getToken } from "./auth";
import { showToast } from "./toast";
import { spendPointForGenerate } from "./points";
import { hideAllViews, showView } from "../views/router";
import { escapeHtml, fmtMonth, apiBase, fetchCvDocuments, fetchCvPayload } from "./cvData";
import { RESUME_LAYOUT_KEYS } from "./templateCatalog";
import { Repeatable, type Entry } from "./repeatable";

export interface ResumeExp { company: string; position: string; start: string; end: string; current: boolean; desc: string }
export interface ResumeEdu { institution: string; degree: string; start: string; end: string }
export interface ResumeProj { name: string; url: string; desc: string }

export interface ResumeData {
  full_name: string; // nama (dipakai backend untuk judul dokumen)
  target_role: string; // headline
  website: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  summary: string;
  experiences: ResumeExp[];
  education: ResumeEdu[];
  projects: ResumeProj[];
  skills: string[];
  theme: number;
  photo_data_url: string | null;
}

// Pemetaan field form (data-rf) → properti ResumeData.
const FIELD_MAP: Record<string, keyof ResumeData> = {
  name: "full_name",
  headline: "target_role",
  website: "website",
  email: "email",
  phone: "phone",
  location: "location",
  linkedin: "linkedin",
  summary: "summary",
};

const expList = new Repeatable({ stepId: "resume-step-2", attr: "data-rf", prefix: "exp_", emptyText: "Belum ada pengalaman. Klik \"Tambah Peran\" untuk menambah.", onChange: () => updateResumeLivePreview() });
const eduList = new Repeatable({ stepId: "resume-step-3", attr: "data-rf", prefix: "edu_", emptyText: "Belum ada pendidikan. Klik \"Tambah Pendidikan\" untuk menambah.", onChange: () => updateResumeLivePreview() });
const projList = new Repeatable({ stepId: "resume-step-4", attr: "data-rf", prefix: "proj_", emptyText: "Belum ada proyek. Klik \"Tambah Proyek\" untuk menambah.", onChange: () => updateResumeLivePreview() });

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Resume lama menyimpan satu pengalaman/pendidikan/proyek sebagai field datar. */
function normalizeResume(raw: ResumeData): ResumeData {
  const d = raw as unknown as Record<string, unknown>;
  const flat = (k: string): string => str(d[k]);
  if (!Array.isArray(d.experiences)) {
    d.experiences = flat("exp_company") || flat("exp_position")
      ? [{ company: flat("exp_company"), position: flat("exp_position"), start: flat("exp_start"), end: flat("exp_end"), current: !!d.exp_current, desc: flat("exp_desc") }]
      : [];
  }
  if (!Array.isArray(d.education)) {
    d.education = flat("edu_institution") || flat("edu_degree")
      ? [{ institution: flat("edu_institution"), degree: flat("edu_degree"), start: flat("edu_start"), end: flat("edu_end") }]
      : [];
  }
  if (!Array.isArray(d.projects)) {
    d.projects = flat("proj_name") ? [{ name: flat("proj_name"), url: flat("proj_url"), desc: flat("proj_desc") }] : [];
  }
  if (!Array.isArray(d.skills)) d.skills = [];
  return d as unknown as ResumeData;
}

let selectedTheme = 0;
let photoDataUrl: string | null = null;

interface Palette {
  name: string;
  side: string; // warna panel samping / banner
  sideText: string;
  accent: string;
  chip: string;
  page: string;
  pageText: string;
  banner?: boolean;
}

const THEMES: Palette[] = [
  { name: "Prisma Modern", side: "#312e81", sideText: "#ffffff", accent: "#6366f1", chip: "#3730a3", page: "#ffffff", pageText: "#0f172a" },
  { name: "Dua Kolom Klasik", side: "#1e293b", sideText: "#ffffff", accent: "#475569", chip: "#334155", page: "#ffffff", pageText: "#0f172a" },
  { name: "Mode Gelap Kreatif", side: "#1a1033", sideText: "#f5f3ff", accent: "#d946ef", chip: "#3b1a5e", page: "#0f0a1f", pageText: "#f1f5f9" },
  { name: "Grid Portofolio", side: "#064e3b", sideText: "#ffffff", accent: "#10b981", chip: "#065f46", page: "#ffffff", pageText: "#0f172a" },
  { name: "Banner Korporat", side: "#1d4ed8", sideText: "#ffffff", accent: "#2563eb", chip: "#1e40af", page: "#ffffff", pageText: "#0f172a", banner: true },
  { name: "Timeline Akademik", side: "#134e4a", sideText: "#ffffff", accent: "#f59e0b", chip: "#115e59", page: "#fffbeb", pageText: "#1c1917" },
];

function fields(): HTMLInputElement[] {
  return Array.from(document.querySelectorAll<HTMLInputElement>("#view-design-resume [data-rf]"));
}

const REPEAT_PREFIX = /^(exp|edu|proj)_/;

export function collectResumeForm(): ResumeData {
  const data: ResumeData = {
    full_name: "", target_role: "", website: "", email: "", phone: "", location: "",
    linkedin: "", summary: "", experiences: [], education: [], projects: [],
    skills: [], theme: selectedTheme, photo_data_url: photoDataUrl,
  };
  fields().forEach((el) => {
    const key = el.dataset.rf ?? "";
    if (REPEAT_PREFIX.test(key) || key === "photo") return;
    const val = (el.value ?? "").trim();
    if (key === "skills") {
      data.skills = val.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    } else if (FIELD_MAP[key]) {
      (data as unknown as Record<string, unknown>)[FIELD_MAP[key]] = val;
    }
  });
  data.experiences = expList.collect().map((e) => ({
    company: str(e.company), position: str(e.position), start: str(e.start),
    end: e.current ? "" : str(e.end), current: !!e.current, desc: str(e.desc),
  }));
  data.education = eduList.collect().map((e) => ({
    institution: str(e.institution), degree: str(e.degree), start: str(e.start), end: str(e.end),
  }));
  data.projects = projList.collect().map((e) => ({ name: str(e.name), url: str(e.url), desc: str(e.desc) }));
  return data;
}

export function clearResumeForm(): void {
  fields().forEach((el) => {
    if (REPEAT_PREFIX.test(el.dataset.rf ?? "")) return;
    if (el.type === "checkbox") el.checked = false;
    else if (el.type !== "file") el.value = "";
  });
  expList.reset();
  eduList.reset();
  projList.reset();
  photoDataUrl = null;
  setPhotoPreview(null);
  updateResumeLivePreview();
}

export function fillResumeForm(raw: ResumeData): void {
  const d = normalizeResume(raw);
  fields().forEach((el) => {
    const key = el.dataset.rf ?? "";
    if (REPEAT_PREFIX.test(key) || key === "photo") return;
    if (key === "skills") el.value = (d.skills ?? []).join(", ");
    else if (FIELD_MAP[key]) el.value = String((d as unknown as Record<string, unknown>)[FIELD_MAP[key]] ?? "");
  });
  expList.fill(d.experiences as unknown as Entry[]);
  eduList.fill(d.education as unknown as Entry[]);
  projList.fill(d.projects as unknown as Entry[]);
  photoDataUrl = d.photo_data_url ?? null;
  setPhotoPreview(photoDataUrl);
  setTheme(Number.isInteger(d.theme) ? d.theme : 0);
  updateResumeLivePreview();
}

// ── Foto ─────────────────────────────────────────────────────────────

function setPhotoPreview(url: string | null): void {
  const input = document.querySelector<HTMLInputElement>('#view-design-resume [data-rf="photo"]');
  const label = input?.closest("label");
  if (!label) return;
  let img = label.querySelector<HTMLImageElement>("img.rf-photo");
  if (!url) {
    img?.remove();
    return;
  }
  if (!img) {
    img = document.createElement("img");
    img.className = "rf-photo absolute inset-0 w-full h-full object-cover rounded-full pointer-events-none";
    label.appendChild(img);
  }
  img.src = url;
}

function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("img"));
      img.onload = () => {
        const size = 320;
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const ctx = c.getContext("2d");
        if (!ctx) return reject(new Error("ctx"));
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// ── Tema ─────────────────────────────────────────────────────────────

function themeLabels(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#resume-theme-selector label"));
}

function setTheme(i: number): void {
  selectedTheme = Math.max(0, Math.min(THEMES.length - 1, i));
  themeLabels().forEach((l, idx) => {
    l.classList.toggle("ring-2", idx === selectedTheme);
    l.classList.toggle("ring-indigo-500", idx === selectedTheme);
  });
}

// ── Render hasil ─────────────────────────────────────────────────────

function initials(name: string): string {
  return (
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "CV"
  );
}

function period(start: string, end: string, current: boolean): string {
  const s = start ? fmtMonth(start) : "";
  const e = current ? "Sekarang" : end ? fmtMonth(end) : "";
  return [s, e].filter(Boolean).join(" - ");
}

export function renderResume(raw: ResumeData, root: HTMLElement | null): void {
  if (!root) return;
  const d = normalizeResume(raw);
  const t = THEMES[d.theme] ?? THEMES[0];
  const e = escapeHtml;
  const names = d.full_name.split(" ");
  const first = names.shift() ?? "";
  const rest = names.join(" ");
  const muted = t.page === "#0f0a1f" ? "#cbd5e1" : "#475569";

  const avatar = d.photo_data_url
    ? `<img src="${d.photo_data_url}" alt="Foto" style="width:8rem;height:8rem;border-radius:9999px;object-fit:cover;border:4px solid rgba(255,255,255,.25)"/>`
    : `<div style="width:8rem;height:8rem;border-radius:9999px;background:${t.chip};border:4px solid rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-size:2.25rem;font-weight:800">${e(initials(d.full_name))}</div>`;

  const contact = [
    ["Email", d.email],
    ["Telepon", d.phone],
    ["Lokasi", d.location],
    ["Website", d.website],
    ["LinkedIn", d.linkedin],
  ]
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<li style="display:flex;flex-direction:column;gap:2px;word-break:break-word"><span style="opacity:.7;font-weight:600;font-size:.75rem">${k}</span><span>${e(v)}</span></li>`,
    )
    .join("");

  const skills = d.skills
    .map(
      (s) =>
        `<span style="padding:.25rem .75rem;background:${t.chip};border-radius:.5rem;font-size:.75rem;font-weight:500">${e(s)}</span>`,
    )
    .join("");

  const heading = (txt: string) =>
    `<h3 style="font-size:.75rem;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:${t.accent};margin-bottom:1rem">${txt}</h3>`;

  const timeline = (title: string, sub: string, meta: string, desc: string) =>
    `<div style="position:relative;padding-left:1.25rem;border-left:2px solid ${t.accent}55;margin-bottom:1.25rem">
       <span style="position:absolute;left:-7px;top:6px;width:12px;height:12px;border-radius:9999px;background:${t.accent}"></span>
       <h4 style="font-weight:700;font-size:1rem">${e(title)}</h4>
       <p style="color:${muted};font-size:.8rem;margin:2px 0 6px">${e(sub)}${sub && meta ? " • " : ""}${e(meta)}</p>
       ${desc ? `<p style="font-size:.875rem;white-space:pre-line">${e(desc)}</p>` : ""}
     </div>`;

  const sections: string[] = [];
  if (d.summary) sections.push(`<section style="margin-bottom:2rem">${heading("Tentang Saya")}<p style="line-height:1.7">${e(d.summary)}</p></section>`);
  if (d.experiences.length)
    sections.push(`<section style="margin-bottom:2rem">${heading("Pengalaman")}${d.experiences.map((x) => timeline(x.position || x.company, x.position ? x.company : "", period(x.start, x.end, x.current), x.desc)).join("")}</section>`);
  if (d.education.length)
    sections.push(`<section style="margin-bottom:2rem">${heading("Pendidikan")}${d.education.map((x) => timeline(x.institution || x.degree, x.institution ? x.degree : "", [x.start, x.end].filter(Boolean).join(" - "), "")).join("")}</section>`);
  if (d.projects.length)
    sections.push(`<section>${heading("Proyek")}${d.projects.map((x) => timeline(x.name, x.url, "", x.desc)).join("")}</section>`);

  const nameBlock = `<h1 style="font-size:2.5rem;font-weight:800;line-height:1.1;letter-spacing:-.02em">${e(first)} <span style="color:${t.accent}">${e(rest)}</span></h1>
     ${d.target_role ? `<h2 style="font-size:1.1rem;margin-top:.5rem;color:${muted}">${e(d.target_role)}</h2>` : ""}
     <div style="width:3rem;height:4px;background:${t.accent};margin-top:1.25rem"></div>`;

  const side = `<aside style="background:${t.side};color:${t.sideText};padding:2.5rem;display:flex;flex-direction:column;gap:2rem;${t.banner ? "" : "flex:0 0 33%"}">
      ${t.banner ? "" : `<div style="display:flex;justify-content:center">${avatar}</div>`}
      <div><h3 style="font-size:.75rem;font-weight:800;letter-spacing:.2em;text-transform:uppercase;opacity:.7;margin-bottom:.75rem">Kontak</h3><ul style="list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:.75rem;font-size:.85rem">${contact || "<li>-</li>"}</ul></div>
      ${skills ? `<div><h3 style="font-size:.75rem;font-weight:800;letter-spacing:.2em;text-transform:uppercase;opacity:.7;margin-bottom:.75rem">Keahlian</h3><div style="display:flex;flex-wrap:wrap;gap:.5rem">${skills}</div></div>` : ""}
    </aside>`;

  root.className = "max-w-5xl mx-auto rounded-2xl shadow-2xl overflow-hidden font-sans text-sm relative";
  root.style.cssText = `background:${t.page};color:${t.pageText}`;
  root.innerHTML = t.banner
    ? `<header style="background:${t.side};color:${t.sideText};padding:2.5rem;display:flex;gap:1.5rem;align-items:center;flex-wrap:wrap">${avatar}<div><h1 style="font-size:2.5rem;font-weight:800;line-height:1.1">${e(d.full_name)}</h1>${d.target_role ? `<h2 style="opacity:.85;margin-top:.5rem;font-size:1.1rem">${e(d.target_role)}</h2>` : ""}</div></header>
       <div style="display:flex;flex-wrap:wrap"><div style="flex:1 1 320px;padding:2.5rem">${sections.join("")}</div><div style="flex:0 0 280px;max-width:100%">${side}</div></div>`
    : `<div style="display:flex;flex-wrap:wrap">${side}<main style="flex:1 1 320px;padding:2.5rem 3rem"><div style="margin-bottom:2.5rem">${nameBlock}</div>${sections.join("")}</main></div>`;
}

// ── Simpan / daftar via backend ──────────────────────────────────────

function headers(): Record<string, string> {
  return { "Content-Type": "application/json", Authorization: `Bearer ${getToken() ?? ""}` };
}

/** Resume yang tampil di halaman hasil + id dokumennya di server (untuk asisten AI). */
let currentResume: ResumeData | null = null;
let currentResumeDocId: number | null = null;
export const getCurrentResume = (): ResumeData | null => currentResume;
export const getCurrentResumeDocId = (): number | null => currentResumeDocId;
export function showResumeResult(d: ResumeData): void {
  currentResume = d;
  renderResume(d, document.getElementById("resume-document-container"));
}

export async function saveResumeToServer(d: ResumeData): Promise<boolean> {
  if (!getToken()) {
    showToast("Sesi berakhir. Silakan login ulang untuk menyimpan resume.");
    return false;
  }
  try {
    const res = await fetch(`${apiBase()}/cv.php?type=resume`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(d),
    });
    const json = await res.json().catch(() => null);
    if (!json?.ok) {
      showToast(json?.message ?? "Gagal menyimpan resume ke server.");
      return false;
    }
    currentResumeDocId = json.document?.id ?? null;
    window.dispatchEvent(new Event("jagocv:docs-changed"));
    showToast(`Resume tersimpan sebagai ${json.document?.doc_code ?? "dokumen baru"} di akun Anda ✅`);
    return true;
  } catch {
    showToast("Server tidak terjangkau. Resume belum tersimpan.");
    return false;
  }
}

async function fetchResume(id: number): Promise<ResumeData | null> {
  try {
    const res = await fetch(`${apiBase()}/cv.php?id=${id}`, { headers: headers() });
    const json = await res.json().catch(() => null);
    if (!json?.ok || !json.payload) {
      showToast(json?.message ?? "Detail resume tidak ditemukan.");
      return null;
    }
    return normalizeResume(json.payload as ResumeData);
  } catch {
    showToast("Server tidak terjangkau.");
    return null;
  }
}

export async function duplicateResumeDocument(id: number): Promise<boolean> {
  const d = await fetchResume(id);
  if (!d) return false;
  d.full_name = `${d.full_name} (salinan)`;
  try {
    const res = await fetch(`${apiBase()}/cv.php?type=resume`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(d),
    });
    const json = await res.json().catch(() => null);
    if (!json?.ok) showToast(json?.message ?? "Gagal menduplikasi dokumen.");
    return !!json?.ok;
  } catch {
    showToast("Server tidak terjangkau.");
    return false;
  }
}

function showResult(): void {
  hideAllViews();
  showView(document.getElementById("view-resume-result"));
}

export function downloadResumePdf(): void {
  const doc = document.getElementById("resume-document-container");
  if (!doc) return;
  let style = document.getElementById("resume-print-style") as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = "resume-print-style";
    document.head.appendChild(style);
  }
  style.textContent = `@media print {
    @page { margin: 0 }
    body * { visibility: hidden !important; }
    #resume-document-container, #resume-document-container * { visibility: visible !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    #resume-document-container { position: absolute !important; left: 0; top: 0; width: 100%; box-shadow: none !important; border-radius: 0 !important; }
  }`;
  const cleanup = (): void => {
    style?.remove();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  showToast('Pilih "Save as PDF" pada dialog cetak untuk mengunduh resume Anda.');
  setTimeout(() => window.print(), 150);
}

export async function openResumeDocument(id: number, download = false): Promise<void> {
  const d = await fetchResume(id);
  if (!d) return;
  currentResumeDocId = id;
  showResumeResult(d);
  showResult();
  if (download) setTimeout(downloadResumePdf, 300);
}

export async function editResumeDocument(id: number): Promise<void> {
  const d = await fetchResume(id);
  if (!d) return;
  clearResumeForm();
  fillResumeForm(d);
  hideAllViews();
  showView(document.getElementById("view-design-resume"));
  (window as any).goToResumeStep?.(1);
  showToast("Resume dimuat ke form. Ubah lalu hasilkan lagi untuk menyimpan sebagai resume baru.");
}

// ── Alur generate ────────────────────────────────────────────────────

export async function generateResumeFromForm(): Promise<void> {
  const d = collectResumeForm();
  if (!d.full_name) {
    showToast("Nama wajib diisi (Step 1) sebelum menghasilkan resume.");
    (window as any).goToResumeStep?.(1);
    document.querySelector<HTMLInputElement>('[data-rf="name"]')?.focus();
    return;
  }
  if (!d.email) {
    showToast("Email wajib diisi (Step 1) sebelum menghasilkan resume.");
    (window as any).goToResumeStep?.(1);
    document.querySelector<HTMLInputElement>('[data-rf="email"]')?.focus();
    return;
  }
  const allowed = await spendPointForGenerate(RESUME_LAYOUT_KEYS[selectedTheme]);
  if (!allowed) return;

  currentResumeDocId = null;
  const saved = await saveResumeToServer(d);
  showResumeResult(d);
  showResult();
  if (saved) {
    clearResumeForm();
    showToast("Resume Visual berhasil dibuat! ✨");
  }
}

/** Pratinjau live di kolom kanan builder (diskalakan agar muat satu halaman). */
export function updateResumeLivePreview(): void {
  const box = document.getElementById("resume-live-preview");
  const inner = document.getElementById("resume-live-inner");
  if (!box || !inner) return;
  const d = collectResumeForm();
  const demo = !d.full_name && !d.summary && !d.experiences.length && !d.education.length;
  if (!d.full_name) d.full_name = "Nama Anda";
  if (!d.target_role) d.target_role = "Headline profesional";
  if (demo) {
    d.summary = "Ringkasan singkat tentang Anda akan tampil di sini.";
    d.email = d.email || "email@contoh.com";
    d.experiences = [{ company: "Nama Perusahaan", position: "Posisi Anda", start: "", end: "", current: false, desc: "" }];
    d.skills = d.skills.length ? d.skills : ["Keahlian 1", "Keahlian 2"];
  }
  renderResume(d, inner);
  inner.style.cssText = "position:absolute;top:0;left:0;width:820px;transform-origin:top left;" + inner.style.cssText;
  const scale = box.clientWidth / 820;
  inner.style.transform = `scale(${scale})`;
  // Isi penuh satu halaman A4 agar panel samping memanjang sampai bawah.
  const page = inner.lastElementChild as HTMLElement | null;
  if (page) page.style.minHeight = `${box.clientHeight / scale}px`;
}

export function bindResumeFormEvents(): void {
  document.getElementById("btn-import-ats")?.addEventListener("click", () => void importAtsIntoResume());
  expList.init();
  eduList.init();
  projList.init();
  const manual = document.getElementById("container-resume-manual");
  manual?.addEventListener("input", updateResumeLivePreview);
  manual?.addEventListener("change", updateResumeLivePreview);
  const box = document.getElementById("resume-live-preview");
  if (box && "ResizeObserver" in window) new ResizeObserver(updateResumeLivePreview).observe(box);
  document.getElementById("btn-result-to-dashboard-resume")?.addEventListener("click", () => {
    hideAllViews();
    showView(document.getElementById("view-dashboard"));
  });

  document
    .querySelector<HTMLInputElement>('#view-design-resume [data-rf="photo"]')
    ?.addEventListener("change", async (ev) => {
      const f = (ev.target as HTMLInputElement).files?.[0];
      if (!f) return;
      try {
        photoDataUrl = await shrinkImage(f);
        setPhotoPreview(photoDataUrl);
        updateResumeLivePreview();
      } catch {
        showToast("Foto tidak dapat dibaca.");
      }
    });

  themeLabels().forEach((l, i) =>
    l.addEventListener("click", () => {
      setTheme(i);
      updateResumeLivePreview();
    }),
  );
  setTheme(0);
  updateResumeLivePreview();

  document.getElementById("btn-manual-generate-resume")?.addEventListener("click", (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    if (btn.disabled) return;
    btn.disabled = true;
    void generateResumeFromForm().finally(() => (btn.disabled = false));
  });

  document.getElementById("btn-resume-download")?.addEventListener("click", downloadResumePdf);
}


/** Isi form resume dari CV ATS terbaru milik user (tema & foto resume tetap). */
export async function importAtsIntoResume(): Promise<void> {
  if (!getToken()) {
    showToast("Masuk dulu untuk mengimpor data CV ATS.");
    return;
  }
  const docs = await fetchCvDocuments();
  const latest = docs
    .filter((d) => d.type === "ATS CV")
    .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at))[0];
  if (!latest) {
    showToast("Belum ada CV ATS. Buat CV ATS dulu untuk bisa mengimpor datanya.");
    return;
  }
  const cv = await fetchCvPayload(latest.id);
  if (!cv) return;
  const base = collectResumeForm();
  fillResumeForm({
    ...base,
    full_name: cv.full_name,
    target_role: cv.target_role,
    email: cv.email,
    phone: cv.phone,
    location: cv.location,
    linkedin: cv.linkedin_url,
    website: cv.portfolio_url,
    summary: cv.summary,
    skills: cv.skills,
    experiences: cv.experiences.map((x) => ({
      company: x.company, position: x.position, start: x.start_date,
      end: x.current ? "" : x.end_date, current: !!x.current, desc: x.description,
    })),
    education: cv.education.map((x) => ({
      institution: x.institution,
      degree: [x.degree, x.field_of_study].filter(Boolean).join(" - "),
      start: x.start_year, end: x.end_year,
    })),
  });
  showToast(`Data dari "${latest.title}" berhasil diimpor.`);
}
