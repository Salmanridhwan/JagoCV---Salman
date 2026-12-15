// ─────────────────────────────────────────────────────────────────────
// Bagian form berulang (pengalaman / pendidikan / proyek):
//  - "Tambah ..." menggandakan blok kosong
//  - tombol hapus menghapus blok (boleh sampai kosong)
//  - checkbox "masih bekerja" menyembunyikan input selesai dan
//    melebarkan input mulai.
// ─────────────────────────────────────────────────────────────────────

export interface RepeatableConfig {
  /** id elemen langkah, mis. "resume-step-2" */
  stepId: string;
  /** nama atribut data pada input: "data-rf" | "data-pf" */
  attr: "data-rf" | "data-pf" | "name";
  /** awalan kunci field, mis. "exp_" */
  prefix: string;
  /** teks kosong saat semua blok dihapus */
  emptyText: string;
  /** dipanggil tiap struktur/isi berubah (untuk pratinjau live) */
  onChange: () => void;
}

export type Entry = Record<string, string | boolean>;

let uid = 0;

/** Perkecil gambar ke ukuran thumbnail (JPEG data URL) agar ringan disimpan. */
function shrinkImage(file: File, w = 480, h = 300): Promise<string> {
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
        ctx.drawImage(img, (w - img.width * r) / 2, (h - img.height * r) / 2, img.width * r, img.height * r);
        resolve(c.toDataURL("image/jpeg", 0.8));
      };
      img.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });
}

function setThumb(input: HTMLInputElement, url: string): void {
  const label = input.closest("label");
  if (!label) return;
  input.dataset.dataUrl = url;
  label.classList.add("relative", "overflow-hidden");
  let img = label.querySelector<HTMLImageElement>("img.pf-img");
  if (!url) {
    img?.remove();
    delete input.dataset.dataUrl;
    return;
  }
  if (!img) {
    img = document.createElement("img");
    img.className = "pf-img absolute inset-0 w-full h-full object-cover pointer-events-none";
    label.appendChild(img);
  }
  img.src = url;
}

export class Repeatable {
  private list!: HTMLElement;
  private template!: HTMLElement;
  private hint: HTMLElement;
  private anchor: Element | null = null;
  private ready = false;

  constructor(private cfg: RepeatableConfig) {
    this.hint = document.createElement("p");
    this.hint.className = "text-sm text-slate-500 dark:text-slate-400 text-center py-6 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl";
    this.hint.textContent = cfg.emptyText;
  }

  private step(): HTMLElement | null {
    return document.getElementById(this.cfg.stepId);
  }

  private blocks(): HTMLElement[] {
    return Array.from(this.list.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement && c.hasAttribute("data-rep-block"),
    );
  }

  private inputs(block: HTMLElement): HTMLInputElement[] {
    return Array.from(
      block.querySelectorAll<HTMLInputElement>(`[${this.cfg.attr}^="${this.cfg.prefix}"]`),
    );
  }

  private key(el: HTMLElement): string {
    return (el.getAttribute(this.cfg.attr) ?? "").slice(this.cfg.prefix.length);
  }

  /** Pasang listener & ambil blok pertama sebagai templat. */
  init(): void {
    const step = this.step();
    if (!step || this.ready) return;
    const del = step.querySelector<HTMLButtonElement>('button[title="Hapus"]');
    const first = del?.parentElement as HTMLElement | null;
    if (!first || !first.parentElement) return;
    this.list = first.parentElement;
    this.anchor = first.nextElementSibling; // penanda posisi (mis. tombol navigasi di bawah)
    this.template = first.cloneNode(true) as HTMLElement;
    this.clearBlock(this.template);
    this.ready = true;

    const addBtn = Array.from(step.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      /^\s*Tambah/.test(b.textContent ?? ""),
    );
    addBtn?.setAttribute("type", "button");
    addBtn?.addEventListener("click", () => {
      this.addBlock(true);
      this.cfg.onChange();
    });

    // Delegasi: hapus & checkbox bekerja pada blok mana pun (termasuk klon).
    this.list.addEventListener("click", (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[title="Hapus"]');
      if (!btn) return;
      ev.preventDefault();
      btn.closest<HTMLElement>("[data-rep-block]")?.remove();
      this.syncHint();
      this.cfg.onChange();
    });
    this.list.addEventListener("change", (ev) => {
      const t = ev.target as HTMLInputElement;
      if (t.type === "file") {
        const f = t.files?.[0];
        if (f) {
          shrinkImage(f)
            .then((u) => {
              setThumb(t, u);
              this.cfg.onChange();
            })
            .catch(() => undefined);
        }
        return;
      }
      if (t.type === "checkbox") this.applyCurrent(t.closest<HTMLElement>("[data-rep-block]"));
    });

    this.prepare(first);
  }

  private prepare(block: HTMLElement): void {
    block.setAttribute("data-rep-block", "");
    block.querySelector<HTMLButtonElement>('button[title="Hapus"]')?.setAttribute("type", "button");
    // id/for unik untuk checkbox hasil klon.
    block.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((cb) => {
      const id = `rep-${this.cfg.prefix}${++uid}`;
      const lab = block.querySelector<HTMLLabelElement>(`label[for="${cb.id}"]`);
      cb.id = id;
      if (lab) lab.htmlFor = id;
    });
    this.applyCurrent(block);
  }

  private clearBlock(block: HTMLElement): void {
    block.querySelectorAll<HTMLInputElement>("input, textarea").forEach((el) => {
      if (el.type === "checkbox") el.checked = false;
      else if (el.type !== "file") el.value = "";
      else {
        el.value = "";
        delete el.dataset.dataUrl;
      }
    });
    block.querySelectorAll("img.pf-img").forEach((i) => i.remove());
  }

  private applyCurrent(block: HTMLElement | null): void {
    if (!block) return;
    const cur = this.inputs(block).find((i) => this.key(i) === "current");
    const end = this.inputs(block).find((i) => this.key(i) === "end");
    const start = this.inputs(block).find((i) => this.key(i) === "start");
    if (!cur || !end || !start) return;
    const wrap = (el: HTMLElement): HTMLElement =>
      el.parentElement && getComputedStyle(el.parentElement).display === "grid" ? el : (el.parentElement as HTMLElement);
    const endW = wrap(end);
    const startW = wrap(start);
    const hide = cur.checked;
    endW.classList.toggle("hidden", hide);
    startW.classList.toggle(this.cfg.attr === "data-pf" ? "col-span-2" : "md:col-span-2", hide);
    if (hide) end.value = "";
  }

  private syncHint(): void {
    const empty = this.blocks().length === 0;
    if (empty && !this.hint.isConnected) this.list.insertBefore(this.hint, this.anchor);
    if (!empty && this.hint.isConnected) this.hint.remove();
  }

  private addBlock(focus: boolean): HTMLElement {
    const b = this.template.cloneNode(true) as HTMLElement;
    this.prepare(b);
    this.hint.remove();
    this.list.insertBefore(b, this.anchor);
    if (focus) b.querySelector<HTMLInputElement>("input:not([type=checkbox]):not([type=file]), textarea")?.focus();
    return b;
  }

  /** Baca semua blok → daftar entri (kunci tanpa awalan). */
  collect(): Entry[] {
    if (!this.ready) return [];
    return this.blocks()
      .map((b) => {
        const e: Entry = {};
        this.inputs(b).forEach((el) => {
          if (el.type === "file") {
            e[this.key(el)] = el.dataset.dataUrl ?? "";
            return;
          }
          e[this.key(el)] = el.type === "checkbox" ? el.checked : (el.value ?? "").trim();
        });
        return e;
      })
      .filter((e) => Object.values(e).some((v) => v === true || (typeof v === "string" && v !== "")));
  }

  /** Ganti seluruh blok dengan entri tertentu (kosong → tampilkan hint). */
  fill(entries: Entry[]): void {
    if (!this.ready) return;
    this.blocks().forEach((b) => b.remove());
    entries.forEach((en) => {
      const b = this.addBlock(false);
      this.inputs(b).forEach((el) => {
        const v = en[this.key(el)];
        if (el.type === "checkbox") el.checked = !!v;
        else if (el.type === "file") setThumb(el, typeof v === "string" ? v : "");
        else el.value = typeof v === "string" ? v : "";
      });
      this.applyCurrent(b);
    });
    this.syncHint();
  }

  /** Kembalikan ke satu blok kosong (keadaan awal form). */
  reset(): void {
    if (!this.ready) return;
    this.blocks().forEach((b) => b.remove());
    this.addBlock(false);
    this.syncHint();
  }
}
