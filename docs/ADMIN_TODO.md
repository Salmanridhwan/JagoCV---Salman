# Admin — yang masih perlu diperbaiki

Ditandai saat branch `admin-fixes` di-push. Item yang sudah beres ada di riwayat commit.

## Belum dikerjakan
- [x] **Template admin terhubung ke builder CV, Resume, Portofolio** (`backend/templates.php`, `src/js/utils/templateCatalog.ts`). Layout yang di-draft/diarsipkan atau bertoken nonaktif disembunyikan; layout tanpa baris template tetap tersedia. Sisa: template **kustom** (tanpa `layout_key`) belum punya renderer sehingga belum bisa dipilih user, dan nama/thumbnail dari admin belum menggantikan label di builder.
- [x] **Token per template berlaku untuk Resume & Portofolio** (kunci layout dikirim ke `consume.php`; server juga menolak 403 untuk template non-published).
- [x] **"Harga per generate" kini memotong poin.** Rupiah dikonversi ke poin: ceil(biaya / `POINT_VALUE_RP`, bawaan 2000), minimal 1; biaya 0 = gratis; tanpa token terpasang = 1 poin.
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
