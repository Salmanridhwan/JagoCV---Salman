// Halaman "Lihat Contoh Portofolio": daftar portofolio web yang sudah dibuat.
import { getToken } from "../utils/auth";
import { openAdminWhatsApp } from "../utils/whatsapp";
import { launchDashboardApp, launchLoginApp } from "./router";
import { toggleTheme } from "../utils/theme";
import { escapeHtml } from "../utils/cvData";

interface ShowcaseItem {
  name: string;
  category: string;
  url: string;
  thumb: string;
}

const ITEMS: ShowcaseItem[] = [
  {
    name: "Muhammad Hafizh Raharja",
    category: "Full-Stack & AI",
    url: "https://muhammadhafizhraharja.jagoai.dev/",
    thumb: "/showcase/hafizh.jpg",
  },
  {
    name: "Robbi Hendriyanto",
    category: "Akademisi & Startup",
    url: "https://robbi.site/",
    thumb: "/showcase/robbi.jpg",
  },
  {
    name: "Afrisya Dwiky Mauliddinka",
    category: "Portofolio Pribadi",
    url: "https://afrisyadwiky.jagoai.dev/",
    thumb: "/showcase/afrisya.jpg",
  },
];

const VIEW_ID = "view-showcase";
const HIDE_ON_OPEN = ["view-landing", "view-login", "view-register", "app-wrapper"];

function toast(msg: string): void {
  const el = document.getElementById("showcase-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("opacity-0", "translate-y-3");
  window.setTimeout(() => el.classList.add("opacity-0", "translate-y-3"), 3200);
}

function render(): void {
  const grid = document.getElementById("showcase-grid");
  if (!grid) return;
  grid.innerHTML = ITEMS.map(
    (it, i) => `
    <article class="group">
      <div class="relative aspect-[4/5] rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 ring-1 ring-slate-900/10 dark:ring-white/10">
        <img src="${escapeHtml(it.thumb)}" alt="Pratinjau ${escapeHtml(it.name)}" loading="lazy"
          class="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.04]" />
        <div class="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 transition-opacity duration-300 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
          <a href="${escapeHtml(it.url)}" target="_blank" rel="noopener noreferrer"
            class="w-full max-w-[220px] text-center px-5 py-3 rounded-full bg-white text-slate-900 text-sm font-bold hover:bg-blue-50 transition-colors">Lihat Portofolio</a>
          <button type="button" data-request="${i}"
            class="w-full max-w-[220px] px-5 py-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-colors">Request Desain Ini</button>
        </div>
      </div>
      <div class="flex items-baseline justify-between gap-3 mt-3 px-1">
        <h2 class="text-sm font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(it.name)}</h2>
        <span class="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">${escapeHtml(it.category)}</span>
      </div>
    </article>`,
  ).join("");

  grid.querySelectorAll<HTMLButtonElement>("[data-request]").forEach((btn) => {
    btn.addEventListener("click", () => requestDesign(ITEMS[Number(btn.dataset.request)]));
  });
}

function requestDesign(it: ShowcaseItem): void {
  if (!getToken()) {
    // Belum login: arahkan login dulu.
    closeShowcase();
    launchLoginApp();
    return;
  }
  openAdminWhatsApp(
    `Halo Admin JagoCV, saya ingin memesan custom design portofolio web seperti "${it.name}" (${it.url}).`,
  );
  toast("Membuka WhatsApp admin…");
}

function closeShowcase(): void {
  document.getElementById(VIEW_ID)?.classList.add("hidden");
}

export function openShowcase(): void {
  HIDE_ON_OPEN.forEach((id) => {
    const el = document.getElementById(id);
    el?.classList.add("hidden");
    el?.classList.remove("block", "flex");
  });
  const loginBtn = document.getElementById("showcase-login");
  if (loginBtn) loginBtn.style.display = getToken() ? "none" : "";
  document.getElementById(VIEW_ID)?.classList.remove("hidden");
  window.scrollTo(0, 0);
}

function backFromShowcase(): void {
  closeShowcase();
  if (getToken()) {
    launchDashboardApp();
    return;
  }
  const landing = document.getElementById("view-landing");
  landing?.classList.remove("hidden");
  landing?.classList.add("block");
  window.scrollTo(0, 0);
}

export function bindShowcaseEvents(): void {
  render();
  document.getElementById("btn-portfolio-showcase")?.addEventListener("click", openShowcase);
  document.getElementById("showcase-own")?.addEventListener("click", () => {
    if (!getToken()) {
      closeShowcase();
      launchLoginApp();
      return;
    }
    openAdminWhatsApp("Halo Admin JagoCV, saya ingin memesan custom design portofolio web dengan konsep sendiri.");
    toast("Membuka WhatsApp admin…");
  });
  document.getElementById("showcase-back")?.addEventListener("click", backFromShowcase);
  document.getElementById("showcase-logo")?.addEventListener("click", (e) => {
    e.preventDefault();
    backFromShowcase();
  });
  document.getElementById("showcase-theme-toggle")?.addEventListener("click", toggleTheme);
  document.getElementById("showcase-login")?.addEventListener("click", () => {
    closeShowcase();
    launchLoginApp();
  });
}
