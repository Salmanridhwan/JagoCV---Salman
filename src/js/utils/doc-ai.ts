// Asisten AI di halaman hasil Resume Visual & Portofolio Web.
// Pengguna mengetik/memilih permintaan → /backend/ai.php (Gemini) mengubah
// data dokumen → dirender ulang dan disimpan ke dokumen yang sama.
import { apiBase, escapeHtml } from "./cvData";
import { getToken } from "./auth";
import { showToast } from "./toast";
import {
  getCurrentResume, getCurrentResumeDocId, showResumeResult, type ResumeData,
} from "./resume";
import {
  getCurrentPortfolio, getCurrentPortfolioDocId, showPortfolioResult, type PortfolioData,
} from "./portfolio";

type Kind = "resume" | "portfolio";

const str = (v: unknown, fb: string): string => (typeof v === "string" ? v : fb);
const num = (v: unknown, fb: number, max: number): number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : fb;

/** Gabungkan item array: jumlah item dan field non-teks dijaga dari data lama. */
function mergeList<T extends object>(base: T[], ai: unknown, textKeys: (keyof T)[]): T[] {
  const arr = Array.isArray(ai) ? ai : [];
  return base.map((b, i) => {
    const a = (arr[i] ?? {}) as Record<string, unknown>;
    const next = { ...b } as Record<string, unknown>;
    for (const k of textKeys) next[k as string] = str(a[k as string], str((b as Record<string, unknown>)[k as string], ""));
    return next as T;
  });
}

function mergeResume(b: ResumeData, a: Record<string, unknown>): ResumeData {
  const skills = Array.isArray(a.skills) && a.skills.length === b.skills.length ? a.skills.map((x, i) => str(x, b.skills[i])) : b.skills;
  return {
    ...b,
    full_name: str(a.full_name, b.full_name),
    target_role: str(a.target_role, b.target_role),
    summary: str(a.summary, b.summary),
    location: str(a.location, b.location),
    website: str(a.website, b.website),
    linkedin: str(a.linkedin, b.linkedin),
    experiences: mergeList(b.experiences, a.experiences, ["company", "position", "start", "end", "desc"]),
    education: mergeList(b.education, a.education, ["institution", "degree", "start", "end"]),
    projects: mergeList(b.projects, a.projects, ["name", "url", "desc"]),
    skills,
    theme: num(a.theme, b.theme, 5),
  };
}

const ACCENTS = ["#10b981", "#3b82f6", "#6366f1", "#64748b", "#f43f5e", "#f59e0b"];
const FONT_KEYS = ["modern", "elegant", "tech", "playful"];

function mergePortfolio(b: PortfolioData, a: Record<string, unknown>): PortfolioData {
  const skills = Array.isArray(a.skills) && a.skills.length === b.skills.length ? a.skills.map((x, i) => str(x, b.skills[i])) : b.skills;
  return {
    ...b,
    full_name: str(a.full_name, b.full_name),
    target_role: str(a.target_role, b.target_role),
    bio: str(a.bio, b.bio),
    about: str(a.about, b.about),
    location: str(a.location, b.location),
    emoji: str(a.emoji, b.emoji),
    links: mergeList(b.links, a.links, ["title"]),
    projects: mergeList(b.projects, a.projects, ["name", "desc"]),
    experiences: mergeList(b.experiences, a.experiences, ["company", "position", "desc"]),
    education: mergeList(b.education, a.education, ["institution", "degree"]),
    skills,
    layout: num(a.layout, b.layout, 5),
    accent: typeof a.accent === "string" && ACCENTS.includes(a.accent) ? a.accent : b.accent,
    font: typeof a.font === "string" && FONT_KEYS.includes(a.font) ? a.font : b.font,
  };
}

async function persist(id: number | null, type: Kind, data: object): Promise<void> {
  if (!id) return;
  try {
    const res = await fetch(`${apiBase()}/cv.php?update=${id}&type=${type}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken() ?? ""}` },
      body: JSON.stringify(data),
    });
    const json = await res.json().catch(() => null);
    if (json?.ok) window.dispatchEvent(new Event("jagocv:docs-changed"));
    else showToast(json?.message ?? "Perubahan belum tersimpan ke server.");
  } catch {
    showToast("Perubahan belum tersimpan ke server.");
  }
}

async function ask(kind: Kind, instruction: string): Promise<{ reply: string } | null> {
  const base = kind === "resume" ? getCurrentResume() : getCurrentPortfolio();
  if (!base) return null;
  const { photo_data_url, avatar, banner, ...forAi } = base as unknown as Record<string, unknown>;
  void photo_data_url; void avatar; void banner;
  let json: { ok?: boolean; message?: string; result?: { reply?: unknown; data?: Record<string, unknown> } } | null;
  try {
    const res = await fetch(`${apiBase()}/ai.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken() ?? ""}` },
      body: JSON.stringify({ task: "edit_doc", kind, data: forAi, instruction }),
    });
    json = await res.json().catch(() => null);
  } catch {
    return { reply: "Server tidak terjangkau. Coba lagi sebentar lagi." };
  }
  if (!json?.ok) return { reply: json?.message ?? "Layanan AI tidak tersedia." };

  const aiData = json.result?.data;
  if (aiData && typeof aiData === "object") {
    if (kind === "resume") {
      const next = mergeResume(base as ResumeData, aiData);
      showResumeResult(next);
      await persist(getCurrentResumeDocId(), "resume", next);
    } else {
      const next = mergePortfolio(base as PortfolioData, aiData);
      showPortfolioResult(next);
      await persist(getCurrentPortfolioDocId(), "portfolio", next);
    }
  }
  return { reply: typeof json.result?.reply === "string" ? json.result.reply : "Selesai diperbarui." };
}

function bindWidget(viewId: string, kind: Kind): void {
  const widget = document.querySelector<HTMLElement>(`#${viewId} .js-global-chat`);
  if (!widget) return;
  const log = widget.querySelector<HTMLElement>(":scope > div.p-6");
  const input = widget.querySelector<HTMLInputElement>(".js-chat-input");
  const send = widget.querySelector<HTMLButtonElement>(".js-chat-send");
  const quick = Array.from(widget.querySelectorAll<HTMLButtonElement>(".pl-12 button"));
  if (!log || !input || !send) return;

  const bubble = (text: string, mine: boolean): HTMLElement => {
    const row = document.createElement("div");
    row.className = `flex ${mine ? "justify-end" : "items-start gap-4"} mt-1`;
    row.innerHTML = `<div class="${mine ? "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-tr-none" : "bg-indigo-50 dark:bg-white/10 text-slate-800 dark:text-slate-100 rounded-tl-none"} p-3 rounded-2xl text-[13.5px] leading-relaxed max-w-[85%]">${escapeHtml(text)}</div>`;
    log.appendChild(row);
    return row;
  };

  let busy = false;
  const run = async (text: string): Promise<void> => {
    const msg = text.trim();
    if (!msg || busy) return;
    if (!getToken()) {
      showToast("Masuk dulu untuk memakai asisten AI.");
      return;
    }
    busy = true;
    send.disabled = true;
    bubble(msg, true);
    input.value = "";
    const typing = bubble("Sedang memproses…", false);
    const r = await ask(kind, msg);
    typing.remove();
    bubble(r?.reply ?? "Tidak ada dokumen yang bisa diubah.", false);
    busy = false;
    send.disabled = false;
  };

  send.addEventListener("click", () => void run(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void run(input.value);
    }
  });
  quick.forEach((b) => {
    b.type = "button";
    b.addEventListener("click", () => void run((b.textContent ?? "").replace(/^[^\p{L}]+/u, "")));
  });
}

export function bindDocAiAssistants(): void {
  bindWidget("view-resume-result", "resume");
  bindWidget("view-portfolio-result", "portfolio");
}
