// Dashboard view: populate user data, render recent-doc cards, grid/list toggle

import type { UserDashboardData } from "../types";
import {
  fetchCvDocuments,
  deleteCvDocument,
  duplicateCvDocument,
  openCvDocument,
  editCvDocument,
  type ServerCvDoc,
} from "../utils/cvData";
import {
  openResumeDocument,
  editResumeDocument,
  duplicateResumeDocument,
} from "../utils/resume";
import {
  openPortfolioDocument,
  editPortfolioDocument,
  duplicatePortfolioDocument,
} from "../utils/portfolio";

// ─── Populate profile data ────────────────────────────────────────────────────

function populateProfileData(data: UserDashboardData): void {
  const elName = document.getElementById("nav-user-name");
  const elRole = document.getElementById("nav-user-role");
  const elImg = document.getElementById("nav-profile-img") as HTMLImageElement;
  const pfName = document.getElementById("profile-page-name");
  const pfRole = document.getElementById("profile-page-role");
  const pfImg = document.getElementById("profile-page-img") as HTMLImageElement;
  const viewsEl = document.getElementById("lbl-portfolio-views");

  if (elName) elName.textContent = data.name;
  if (elRole) elRole.textContent = data.role;
  if (elImg) elImg.src = data.profileImageUrl;
  if (pfName) pfName.textContent = data.name;
  if (pfRole) pfRole.textContent = data.role;
  if (pfImg) pfImg.src = data.profileImageUrl;
  if (viewsEl) viewsEl.textContent = data.portfolioViews.toString();
}

// ─── Konfigurasi WhatsApp admin ──────────────────────────────────────────────
// Nomor WhatsApp admin (format internasional tanpa "+").
const ADMIN_WHATSAPP_NUMBER = "6282115190863";
const CUSTOM_WA_TEXT =
  "Halo Admin JagoCV, saya ingin memesan custom design portofolio web.";

function openAdminWhatsApp(): void {
  const base = ADMIN_WHATSAPP_NUMBER
    ? `https://wa.me/${ADMIN_WHATSAPP_NUMBER}`
    : "https://wa.me/";
  window.open(
    `${base}?text=${encodeURIComponent(CUSTOM_WA_TEXT)}`,
    "_blank",
    "noopener,noreferrer",
  );
}

// ─── Render docs ─────────────────────────────────────────────────────────────

type Doc = UserDashboardData["recentDocs"][number] & { dbId: number };

/** "2026-12-12 10:00:00" (waktu server) → "5 menit yang lalu" / "12 Des 2026". */
function relTime(raw: string): string {
  const t = new Date(raw.replace(" ", "T")).getTime();
  if (Number.isNaN(t)) return raw;
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return "Baru saja";
  if (m < 60) return `${m} menit yang lalu`;
  if (m < 1440) return `${Math.round(m / 60)} jam yang lalu`;
  if (m < 10080) return `${Math.round(m / 1440)} hari yang lalu`;
  return new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function fromServer(d: ServerCvDoc): Doc {
  return {
    dbId: d.id,
    id: d.doc_code,
    title: d.title,
    type: (d.type as Doc["type"]) || "ATS CV",
    status: d.status,
    date: relTime(d.created_at),
  };
}

const TYPE_LABEL: Record<string, string> = {
  "ATS CV": "CV ATS",
  "Visual Resume": "Resume",
  "Web Portfolio": "Web Portfolio",
  "Cover Letter": "Cover Letter",
};

function progressOf(doc: Doc): number {
  return doc.status === "Draf" ? 60 : 100;
}

function ring(pct: number): string {
  const r = 15;
  const c = 2 * Math.PI * r;
  const off = c * (1 - pct / 100);
  return `<svg class="w-10 h-10 -rotate-90" viewBox="0 0 36 36"><circle cx="18" cy="18" r="${r}" fill="none" stroke-width="3" class="stroke-slate-200 dark:stroke-slate-700"/><circle class="dash-ring stroke-[#1E5EFF]" data-off="${off}" cx="18" cy="18" r="${r}" fill="none" stroke-width="3" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}"/></svg>`;
}

function thumb(doc: Doc): string {
  const line = (w: string, cls = "bg-slate-200 dark:bg-slate-700") =>
    `<div class="${cls} h-1.5 rounded-full" style="width:${w}"></div>`;
  if (doc.type === "Web Portfolio") {
    return `<div class="grid grid-cols-3 gap-1.5 h-full"><div class="col-span-2 row-span-2 rounded-lg bg-blue-100 dark:bg-blue-500/20"></div><div class="rounded-lg bg-slate-200 dark:bg-slate-700"></div><div class="rounded-lg bg-cyan-100 dark:bg-cyan-500/20"></div><div class="col-span-3 rounded-lg bg-slate-100 dark:bg-slate-800"></div></div>`;
  }
  return `<div class="flex flex-col gap-1.5">${line("45%", "bg-slate-400 dark:bg-slate-500")}${line("30%")}<div class="h-2"></div>${line("100%")}${line("90%")}${line("80%")}<div class="h-2"></div>${line("35%", "bg-slate-400 dark:bg-slate-500")}${line("100%")}${line("85%")}</div>`;
}

const ACTION_BTN =
  "flex-1 py-2 rounded-lg text-xs font-semibold transition-colors";

function buildDocCard(doc: Doc, index: number): HTMLElement {
  const div = document.createElement("div");
  div.dataset.docId = doc.id;
  div.className =
    "dash-rise dash-card group relative rounded-3xl bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col";
  div.style.setProperty("--d", `${index * 70}ms`);
  div.innerHTML = `
    <button data-act="open" class="relative h-44 bg-slate-100 dark:bg-[#070B19] p-5 flex items-start justify-center overflow-hidden text-left">
      <div class="w-32 h-full bg-white dark:bg-slate-900 rounded-md shadow-md border border-slate-100 dark:border-slate-800 p-3 transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-1.5deg]">${thumb(doc)}</div>
    </button>
    <div class="p-4 flex items-center gap-3">
      <div class="shrink-0">${ring(progressOf(doc))}</div>
      <div class="min-w-0">
        <h3 class="text-sm font-bold text-slate-900 dark:text-white truncate">${doc.title}</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400 truncate">${TYPE_LABEL[doc.type] ?? doc.type} · ${doc.date}</p>
      </div>
    </div>
    <div class="px-4 pb-4 flex items-center gap-2">
      <button data-act="edit" class="${ACTION_BTN} text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">Edit</button>
      <button data-act="dup" class="${ACTION_BTN} text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">Duplikat</button>
      <button data-act="del" class="${ACTION_BTN} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">Hapus</button>
      <button data-act="dl" class="${ACTION_BTN} bg-[#1E5EFF] text-white hover:bg-blue-600">Unduh</button>
    </div>`;
  return div;
}

function statusBadge(status: string): string {
  if (status === "Selesai")
    return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
  if (status === "Diterbitkan")
    return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20";
  return "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20";
}

function buildDocRow(doc: Doc): HTMLElement {
  const tr = document.createElement("tr");
  tr.dataset.docId = doc.id;
  tr.className = "hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors";
  tr.innerHTML = `
    <td class="py-4 px-8"><p class="font-bold text-slate-900 dark:text-slate-200">${doc.title}</p><p class="text-xs text-slate-500 mt-1">${doc.id}</p></td>
    <td class="py-4 px-8 text-sm text-slate-600 dark:text-slate-400">${TYPE_LABEL[doc.type] ?? doc.type}</td>
    <td class="py-4 px-8"><span class="inline-flex px-3 py-1 rounded-full text-xs font-bold border ${statusBadge(doc.status)}">${doc.status}</span></td>
    <td class="py-4 px-8 text-sm text-slate-600 dark:text-slate-400">${doc.date}</td>
    <td class="py-4 px-8 text-right"><button data-act="edit" class="text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors">Edit</button></td>`;
  return tr;
}

function matchesFilter(doc: Doc, filter: string): boolean {
  if (filter === "Semua") return true;
  if (filter === "CV ATS") return doc.type === "ATS CV";
  if (filter === "Resume") return doc.type === "Visual Resume";
  if (filter === "Web Portfolio") return doc.type === "Web Portfolio";
  return false;
}

function openDoc(doc: Doc, download = false): Promise<void> {
  if (doc.type === "Visual Resume") return openResumeDocument(doc.dbId, download);
  if (doc.type === "Web Portfolio") return openPortfolioDocument(doc.dbId);
  return openCvDocument(doc.dbId, download);
}
function editDoc(doc: Doc): Promise<void> {
  if (doc.type === "Visual Resume") return editResumeDocument(doc.dbId);
  if (doc.type === "Web Portfolio") return editPortfolioDocument(doc.dbId);
  return editCvDocument(doc.dbId);
}
function dupDoc(doc: Doc): Promise<boolean> {
  if (doc.type === "Visual Resume") return duplicateResumeDocument(doc.dbId);
  if (doc.type === "Web Portfolio") return duplicatePortfolioDocument(doc.dbId);
  return duplicateCvDocument(doc.dbId);
}

// ─── Dashboard controller ────────────────────────────────────────────────────

function initDashboardUi(): void {
  let docs: Doc[] = [];
  let filter = "Semua";

  const grid = document.getElementById("recent-docs-grid");
  const listBody = document.getElementById("recent-docs-list");
  const empty = document.getElementById("dash-empty");
  if (!grid || !listBody || !empty) return;

  const render = (): void => {
    grid.innerHTML = "";
    listBody.innerHTML = "";
    const shown = docs.filter((d) => matchesFilter(d, filter));
    shown.forEach((d, i) => {
      grid.appendChild(buildDocCard(d, i));
      listBody.appendChild(buildDocRow(d));
    });
    document
      .getElementById("recent-docs-list-container")
      ?.classList.toggle("dash-none", shown.length === 0);
    empty.classList.toggle("hidden", shown.length > 0);
    empty.classList.toggle("flex", shown.length === 0);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        grid.querySelectorAll<SVGCircleElement>(".dash-ring").forEach((c) => {
          c.style.strokeDashoffset = c.dataset.off ?? "0";
        }),
      ),
    );
  };

  // Aksi kartu & baris dokumen
  const onAction = (e: Event): void => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    const holder = btn?.closest<HTMLElement>("[data-doc-id]");
    if (!btn || !holder) return;
    const doc = docs.find((d) => d.id === holder.dataset.docId);
    if (!doc) return;
    const toast = (m: string) => (window as any).showToast?.(m);
    switch (btn.dataset.act) {
      case "open":
        void openDoc(doc);
        break;
      case "edit":
        void editDoc(doc);
        break;
      case "dl":
        void openDoc(doc, true);
        break;
      case "dup":
        void dupDoc(doc).then(async (ok) => {
          if (ok) {
            toast("Dokumen diduplikasi");
            await refresh();
          }
        });
        break;
      case "del":
        if (!window.confirm(`Hapus "${doc.title}"? Tindakan ini tidak bisa dibatalkan.`)) break;
        void deleteCvDocument(doc.dbId).then((ok) => {
          if (!ok) return;
          holder.classList.add("dash-doc-out");
          setTimeout(() => {
            docs = docs.filter((d) => d.dbId !== doc.dbId);
            render();
            toast("Dokumen dihapus");
          }, 330);
        });
        break;
    }
  };
  grid.addEventListener("click", onAction);
  listBody.addEventListener("click", onAction);

  // Filter
  const chips = document.querySelectorAll<HTMLButtonElement>("#dash-filters .dash-chip");
  chips.forEach((chip) =>
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter ?? "Semua";
      chips.forEach((c) => c.classList.toggle("is-active", c === chip));
      render();
    }),
  );

  // Menu "+"
  const fab = document.getElementById("dash-fab");
  const menu = document.getElementById("dash-menu");
  const backdrop = document.getElementById("dash-backdrop");
  const setMenu = (open: boolean): void => {
    fab?.classList.toggle("is-open", open);
    menu?.classList.toggle("is-open", open);
    backdrop?.classList.toggle("is-open", open);
    fab?.setAttribute("aria-expanded", String(open));
    menu?.setAttribute("aria-hidden", String(!open));
  };
  fab?.addEventListener("click", () =>
    setMenu(!menu?.classList.contains("is-open")),
  );
  backdrop?.addEventListener("click", () => setMenu(false));

  // Chooser portofolio
  const chooser = document.getElementById("portfolio-chooser");
  const setChooser = (open: boolean): void => {
    chooser?.classList.toggle("is-open", open);
    chooser?.setAttribute("aria-hidden", String(!open));
  };
  chooser?.addEventListener("click", (e) => {
    if (e.target === chooser) setChooser(false);
  });
  document.getElementById("chooser-close")?.addEventListener("click", () => setChooser(false));
  document.getElementById("btn-build-portfolio")?.addEventListener("click", () => setChooser(false));
  document.getElementById("btn-custom-wa")?.addEventListener("click", () => {
    setChooser(false);
    openAdminWhatsApp();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      setMenu(false);
      setChooser(false);
    }
  });

  // Navigasi dari kartu hub & item menu
  const go = (target: string): void => {
    setMenu(false);
    if (target === "cv") document.getElementById("btn-create-cv")?.click();
    else if (target === "resume") document.getElementById("btn-design-resume")?.click();
    else if (target === "portfolio") setChooser(true);
    else if (target === "custom") openAdminWhatsApp();
  };
  const root = document.getElementById("dash-root");
  root?.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("button[id^='btn-preview-dash']")) return; // ditangani gallery.ts
    const el = t.closest<HTMLElement>("[data-go]");
    if (el?.dataset.go) go(el.dataset.go);
  });
  root?.addEventListener("keydown", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("article[data-go]");
    if (el && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      go(el.dataset.go!);
    }
  });
  // Cahaya mengikuti kursor pada kartu
  root?.addEventListener("pointermove", (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>(".dash-card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  });

  // Muat dokumen asli dari server; muat ulang tiap dashboard ditampilkan.
  const refresh = async (): Promise<void> => {
    docs = (await fetchCvDocuments()).map(fromServer);
    render();
  };
  const view = document.getElementById("view-dashboard");
  let wasVisible = false;
  const sync = (): void => {
    const app = document.getElementById("app-wrapper");
    const visible =
      !!view &&
      !view.classList.contains("hidden") &&
      !!app &&
      !app.classList.contains("hidden");
    if (visible && !wasVisible) void refresh();
    wasVisible = visible;
  };
  if (view) {
    new MutationObserver(sync).observe(view, { attributes: true, attributeFilter: ["class"] });
    // Login/logout mengganti pembungkus aplikasi, bukan kelas dashboard.
    const app = document.getElementById("app-wrapper");
    if (app) new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ["class"] });
  }
  window.addEventListener("jagocv:docs-changed", () => void refresh());
  render();
  sync();
}

// ─── Grid / List view toggle ──────────────────────────────────────────────────

function bindGridListToggle(): void {
  const btnGrid = document.getElementById("btn-view-grid");
  const btnList = document.getElementById("btn-view-list");
  const gridContainer = document.getElementById("recent-docs-grid");
  const listContainer = document.getElementById("recent-docs-list-container");
  if (!btnGrid || !btnList || !gridContainer || !listContainer) return;

  const ON = "p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm transition-colors";
  const OFF = "p-1.5 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors";
  btnGrid.addEventListener("click", () => {
    gridContainer.classList.remove("hidden");
    listContainer.classList.add("hidden");
    btnGrid.className = ON;
    btnList.className = OFF;
  });
  btnList.addEventListener("click", () => {
    listContainer.classList.remove("hidden");
    gridContainer.classList.add("hidden");
    btnList.className = ON;
    btnGrid.className = OFF;
  });
}

// ─── Public entry ─────────────────────────────────────────────────────────────

export function populateDashboard(data: UserDashboardData): void {
  populateProfileData(data);
  initDashboardUi();
  bindGridListToggle();
}
