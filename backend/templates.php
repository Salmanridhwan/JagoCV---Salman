<?php
/**
 * GET /backend/templates.php
 * Katalog template untuk aplikasi pengguna (butuh login).
 *
 * Mengembalikan, per layout_key, apakah template tersebut boleh dipakai:
 *   - status 'published' dan token (bila ada) aktif → available = true
 *   - draft / archived, atau token nonaktif          → available = false
 * Layout yang tidak punya baris template dianggap tersedia (kompatibel
 * dengan instalasi lama yang belum menjalankan admin_migration.sql).
 *
 * Respons: { ok, templates: [{ layout_key, name, category, available, reason? }] }
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    json_fail('Metode harus GET.', 405);
}

require_user();

$templates = [];
try {
    $rows = db()->query(
        "SELECT t.layout_key, t.name, t.category, t.status,
                tk.is_active AS token_active, tk.name AS token_name
           FROM templates t
           LEFT JOIN token_packages tk ON tk.id = t.token_package_id
          WHERE t.layout_key IS NOT NULL
          ORDER BY (t.status = 'published') DESC, t.id ASC"
    )->fetchAll();
} catch (PDOException $e) {
    // Tabel template belum dimigrasi → semua layout dianggap tersedia.
    json_response(true, ['templates' => []]);
}

// Satu layout_key bisa punya beberapa baris; yang published didahulukan.
foreach ($rows as $r) {
    $key = (string) $r['layout_key'];
    if (isset($templates[$key])) {
        continue;
    }
    $available = true;
    $reason    = null;
    if ($r['status'] !== 'published') {
        $available = false;
        $reason    = 'Template belum dipublikasikan.';
    } elseif ($r['token_name'] !== null && (int) $r['token_active'] !== 1) {
        $available = false;
        $reason    = 'Token template sedang nonaktif.';
    }
    $templates[$key] = [
        'layout_key' => $key,
        'name'       => (string) $r['name'],
        'category'   => (string) $r['category'],
        'available'  => $available,
        'reason'     => $reason,
    ];
}

json_response(true, ['templates' => array_values($templates)]);
