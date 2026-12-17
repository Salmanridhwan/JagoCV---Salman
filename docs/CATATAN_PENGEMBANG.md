# Catatan Pengembang — setelah merge `admin-fixes` ke `main`

Ditulis saat merge `6331434`. Baca ini sebelum menjalankan `main` di lingkungan baru.

## 1. Langkah wajib di setiap lingkungan (lokal / staging / produksi)
1. **Migrasi database** (aman diulang, butuh MariaDB/MySQL 10.4+):
   - `database/admin_migration.sql` — kolom `users.is_admin` & `users.status`, tabel `templates`, `audit_logs`, `admin_login_attempts`, 3 template awal.
   - `database/token_feature.sql` — tabel `token_packages` dan kolom `templates.token_package_id`.
   - Cek hasilnya di `http://<host>/backend/ping.php` (daftar `missing_tables` harus kosong).
2. **Buat akun admin.** Tidak ada admin atau password bawaan di repo:
   ```bash
   php backend/admin/create_admin.php email@anda.com "Nama Admin"
   ```
   Password (min. 10 karakter) diminta lewat prompt dan tidak ditampilkan. Skrip hanya jalan di CLI.
   Bila DB lama Anda masih punya `admin@jagocv.local` dari versi sebelumnya, **ganti passwordnya** dengan skrip yang sama.
3. **Secret JWT.** Isi `APP_JWT_SECRET` (env atau `.env`, min. 32 karakter acak) di **produksi**. Bila kosong, backend membuat `backend/.jwt_secret` otomatis (acak, gitignored); Apache harus bisa menulis ke folder `backend/`, atau buat berkasnya sendiri:
   ```bash
   openssl rand -hex 32 > backend/.jwt_secret
   ```
   Mengganti secret membuat semua token login lama tidak berlaku.
4. Salin `.env.example` ke `.env`, isi `GEMINI_API_KEY` dan `VITE_GOOGLE_CLIENT_ID`. `.env` tidak boleh di-commit.

## 2. Perilaku yang perlu diketahui
- **Admin** ada di `admin.html` / `admin-login.html` (SPA terpisah, kode di `src/admin/`, endpoint di `backend/admin/`). Token admin berlaku 8 jam dan belum dicabut saat logout.
- **User `suspended` / `banned`** ditolak di login, Google login, dan semua endpoint ber-token (403).
- **Template admin → aplikasi user.** `backend/templates.php` memberi tahu builder (CV, Resume, Portofolio) layout mana yang boleh dipakai: template `draft`/`archived` atau bertoken nonaktif disembunyikan, dan `consume.php` menolaknya (403). Layout tanpa baris template tetap tersedia. Kunci layout harus selaras di tiga tempat: `src/admin/views/templateLayouts.ts`, daftar di `backend/admin/templates.php`, dan `src/js/utils/templateCatalog.ts` (urutan kartu di `design-resume.html` dan `build-portfolio.html`).
- **Harga per generate memotong poin.** Biaya Rupiah pada token template dikonversi: `ceil(biaya / POINT_VALUE_RP)`, minimal 1 poin; biaya 0 = gratis; template tanpa token = 1 poin. `POINT_VALUE_RP` bawaan 2000 (`.env`).
- **CSV ekspor** di admin memakai `csv_row()` (menetralkan sel berawalan `= + - @`). Pakai helper itu untuk ekspor baru.

## 3. Yang belum selesai / hati-hati
- **Pembayaran masih simulasi.** `backend/confirm.php` masih menerima status dari browser, jadi user bisa menandai top up-nya sendiri "sukses". **Jangan dipakai untuk uang nyata** sebelum diganti gateway sungguhan (integrasi JagoAI Pay sempat dikerjakan lalu dibatalkan; belum ada di repo). Halaman Monitoring Transaksi dan void di admin bergantung pada alur ini.
- `database/transaction_gateway.sql` gagal di MariaDB 10.4 (`ON DUPLICATE KEY UPDATE ... VALUES()`, baris 44); jangan dijalankan apa adanya.
- Menu admin "Sistem & Dukungan" (Konfigurasi API AI, Feedback & Laporan, Audit Log Aktivitas, Laporan & Ekspor, Pengaturan Fitur) sengaja belum dibuat dan tampil "Segera". Pencarian topbar, notifikasi, dan tombol bahasa admin juga belum berfungsi. Tabel `audit_logs` sudah terisi oleh aksi admin, jadi menu Audit Log tinggal membuat tampilannya.
- Template **kustom** (tanpa `layout_key`) belum punya renderer sehingga belum bisa dipilih user; nama dan thumbnail dari admin belum menggantikan label di builder.
- Belum diuji: tampilan admin di tablet/ponsel, form "Tambah Template Baru" lewat UI, rate limit login admin (429) di UI.
- Fitur "Kisah Ajaib AI" (cerita singkat → Gemini mengisi form CV/Resume/Portofolio) belum dikerjakan; saat ini hanya mock UI.

Daftar lengkap yang masih terbuka ada di `docs/ADMIN_TODO.md`.
