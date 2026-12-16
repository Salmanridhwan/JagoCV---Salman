# Admin — yang masih perlu diperbaiki

Ditandai saat branch `admin-fixes` di-push. Item yang sudah beres ada di riwayat commit.

## Belum dikerjakan
- [ ] **Template admin belum terhubung ke aplikasi user.** Template yang dibuat/dipublish admin tidak muncul di pilihan builder. Resume & Portofolio memakai layout berupa angka indeks tanpa pemetaan ke `layout_key`; hanya CV ATS (`standar|tech|entry`) yang tersambung.
- [ ] **Token per template hanya berlaku untuk CV ATS.** `resume.ts`, `portfolio.ts` dan tombol resume di `router.ts` memanggil `spendPointForGenerate()` tanpa `layout`, jadi token nonaktif tidak memblokir generate Resume/Portofolio.
- [ ] **"Harga per generate" hanya label.** User tetap dipotong 1 poin; belum ada konversi biaya.
- [ ] **5 menu sidebar "Segera":** Konfigurasi API AI, Feedback & Laporan, Audit Log Aktivitas, Laporan & Ekspor, Pengaturan Fitur. Pencarian topbar, notifikasi, dan tombol bahasa juga belum berfungsi.
- [ ] **Thumbnail template dengan URL rusak** tampil sebagai ikon gambar pecah (belum ada fallback `onerror`).
- [ ] **Token admin tidak dicabut saat logout** (stateless, berlaku sampai kedaluwarsa 8 jam).
- [ ] **Belum diuji:** tampilan admin di tablet/ponsel, form "Tambah Template Baru" lewat UI, dan rate limit login admin (429) di UI.

## Ditunda sengaja (payment gateway)
- [ ] `database/transaction_gateway.sql` gagal di MariaDB 10.4 (`ON DUPLICATE KEY UPDATE ... VALUES()` di baris 44); tabel `transaction_logs` dibuat sebagian.
- [ ] Alur void/konfirmasi pembayaran dan mode simulasi gateway.

## Sebelum deploy produksi
- [ ] Isi `APP_JWT_SECRET` (env/.env) dengan string acak panjang.
- [ ] Ganti password `admin@jagocv.local` lama (`php backend/admin/create_admin.php admin@jagocv.local`).
- [ ] Jalankan `database/admin_migration.sql` dan `database/token_feature.sql` (aman diulang).
