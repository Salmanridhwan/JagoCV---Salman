<?php
/**
 * GET /backend/portfolio_public.php?slug=<tautan-kustom>
 * Mengembalikan isi portofolio web yang dipublikasikan (tanpa login),
 * dipakai oleh halaman publik /?p=<slug>.
 * Bila ada beberapa portofolio dengan tautan sama milik satu akun,
 * yang terbaru diperbarui yang ditampilkan.
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    json_fail('Metode harus GET.', 405);
}

$slug = strtolower((string) ($_GET['slug'] ?? ''));
$slug = preg_replace('/[^a-z0-9_-]/', '', $slug) ?? '';
if ($slug === '') {
    json_fail('Tautan portofolio tidak valid.');
}

$stmt = db()->prepare(
    'SELECT dd.payload
     FROM documents d
     JOIN document_details dd ON dd.document_id = d.id
     WHERE d.type = "Web Portfolio"
       AND JSON_UNQUOTE(JSON_EXTRACT(dd.payload, "$.slug")) = ?
     ORDER BY d.updated_at DESC, d.id DESC
     LIMIT 1'
);
$stmt->execute([$slug]);
$row = $stmt->fetch();
if (!$row) {
    json_fail('Portofolio tidak ditemukan.', 404);
}
$payload = json_decode((string) $row['payload'], true);
if (!is_array($payload)) {
    json_fail('Portofolio tidak ditemukan.', 404);
}
json_response(true, ['payload' => $payload]);
