// Alat AI di halaman hasil CV (Gemini lewat /backend/ai.php).
import { apiBase, escapeHtml, getCurrentCv, getCurrentCvDocId, renderCvResult, type CvFormData } from "./cvData";
import { getToken } from "./auth";
import { showToast } from "./toast";

type Task = "improve" | "translate" | "score" | "typos";

async function callAi(task: Task, data: CvFormData, extra: Record<string, string> = {}): Promise<unknown | null> {
  try {
    const res = await fetch(`${apiBase()}/ai.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken() ?? ""}` },
      body: JSON.stringify({ task, data, ...extra }),
    });
    const json = await res.json().catch(() => null);
    if (!json?.ok) {
      showToast(json?.message ?? "Layanan AI tidak terjangkau.");
      return null;
    }
    return json.result;
  } catch {
    showToast("Server tidak terjangkau.");
    return null;
  }
}

const out = (): HTMLElement | null => document.getElementById("cv-ai-output");

function show(html: string): void {
  const el = out();
  if (!el) return;
  el.innerHTML = html;
  el.classList.remove("hidden");
}

const list = (title: string, items: unknown): string => {
  const arr = Array.isArray(items) ? items.filter((x): x is string => typeof x === "string") : [];
  return arr.length
    ? `<p class="font-semibold mt-3 mb-1">${title}</p><ul class="list-disc pl-5 space-y-1">${arr.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`
    : "";
};

/** Gabungkan hasil AI ke data lama: hanya field teks, struktur & jumlah item dijaga. */
function merge(base: CvFormData, ai: Partial<CvFormData>): CvFormData {
  const str = (v: unknown, fb: string): string => (typeof v === "string" ? v : fb);
  return {
    ...base,
    target_role: str(ai.target_role, base.target_role),
    location: str(ai.location, base.location),
    summary: str(ai.summary, base.summary),
    skills: Array.isArray(ai.skills) && ai.skills.length === base.skills.length
      ? ai.skills.map((x, i) => str(x, base.skills[i]))
      : base.skills,
    experiences: base.experiences.map((x, i) => {
      const a = Array.isArray(ai.experiences) ? ai.experiences[i] : undefined;
      return a ? { ...x, position: str(a.position, x.position), description: str(a.description, x.description) } : x;
    }),
    education: base.education.map((x, i) => {
      const a = Array.isArray(ai.education) ? ai.education[i] : undefined;
      return a ? { ...x, degree: str(a.degree, x.degree), field_of_study: str(a.field_of_study, x.field_of_study) } : x;
    }),
  };
}

async function persist(data: CvFormData): Promise<void> {
  const id = getCurrentCvDocId();
  if (!id) {
    showToast("Perubahan tampil di pratinjau, tetapi dokumen belum tersimpan di server.");
    return;
  }
  try {
    const res = await fetch(`${apiBase()}/cv.php?update=${id}`, {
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

async function run(kind: string, btn: HTMLButtonElement): Promise<void> {
  const data = getCurrentCv();
  if (!data) return;
  if (!getToken()) {
    showToast("Masuk dulu untuk memakai alat AI.");
    return;
  }
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Memproses…";
  try {
    if (kind === "score") {
      const r = (await callAi("score", data)) as { score?: number; strengths?: unknown; issues?: unknown; suggestions?: unknown } | null;
      if (r)
        show(
          `<p class="text-base font-bold">Skor ATS: <span class="text-indigo-600 dark:text-indigo-400">${Math.round(Number(r.score) || 0)}/100</span></p>` +
            list("Kekuatan", r.strengths) + list("Perlu diperbaiki", r.issues) + list("Saran", r.suggestions),
        );
    } else if (kind === "typos") {
      const r = (await callAi("typos", data)) as { issues?: { text?: string; suggestion?: string; where?: string }[] } | null;
      if (r) {
        const issues = Array.isArray(r.issues) ? r.issues : [];
        show(
          issues.length
            ? `<p class="font-semibold mb-1">${issues.length} temuan</p><ul class="list-disc pl-5 space-y-1">${issues
                .map((i) => `<li>“${escapeHtml(String(i.text ?? ""))}” → <b>${escapeHtml(String(i.suggestion ?? ""))}</b> <span class="text-slate-500">(${escapeHtml(String(i.where ?? ""))})</span></li>`)
                .join("")}</ul>`
            : "Tidak ditemukan salah ketik. 👍",
        );
      }
    } else {
      const isTr = kind.startsWith("translate");
      const instruction = (document.getElementById("cv-ai-instruction") as HTMLInputElement | null)?.value ?? "";
      const r = (await callAi(isTr ? "translate" : "improve", data, isTr ? { lang: kind.endsWith("en") ? "en" : "id" } : { instruction })) as Partial<CvFormData> | null;
      if (r) {
        const next = merge(data, r);
        renderCvResult(next, document.getElementById("view-cv-result"));
        await persist(next);
        show("Isi CV sudah diperbarui oleh AI dan disimpan. Periksa hasilnya di bawah.");
      }
    }
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

export function bindCvAiTools(): void {
  document.querySelectorAll<HTMLButtonElement>("#cv-ai-bar [data-ai]").forEach((b) =>
    b.addEventListener("click", () => void run(b.dataset.ai ?? "", b)),
  );
}
