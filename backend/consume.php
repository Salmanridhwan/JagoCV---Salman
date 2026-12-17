<?php
/**
 * POST /backend/consume.php
 * Memakai poin untuk satu kali generate dokumen (CV / Resume / Portfolio).
 * Operasi atomik: poin hanya berkurang bila saldo mencukupi.
 *
 * Body JSON (opsional):
 *   { "layout": "standar", "template_id": 1 }
 *
 * Bila template/layout dikirim, server memeriksa token yang dipasang admin
 * pada template tersebut (templates.token_package_id):
 *   - token belum dipasang  → generate diizinkan (tanpa batas token).
 *   - token nonaktif        → generate DITOLAK 403.
 *   - token aktif           → generate diizinkan; poin yang dipotong dihitung
 *                             dari token_packages.cost_per_generate (Rupiah):
 *                             biaya 0 = gratis (0 poin), selain itu
 *                             ceil(biaya / nilai Rp per poin), minimal 1 poin.
 *                             Tanpa token terpasang → 1 poin.
 *
 * Nilai Rp per poin: POINT_VALUE_RP di .env / environment (bawaan 2000).
 *
 * Respons: { ok, points, message, token? }
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    json_fail('Metode harus POST.', 405);
}

$user   = require_user();
$userId = (int) $user['id'];

$body       = json_body_optional();
$layout     = field_str($body, 'layout');
$templateId = (int) ($body['template_id'] ?? 0);

$pdo = db();

/** Nilai 1 poin dalam Rupiah (konversi biaya per generate → poin). */
function point_value_rp(): int
{
    $v = getenv('POINT_VALUE_RP');
    if (($v === false || $v === '') && is_readable(dirname(__DIR__) . '/.env')
        && preg_match('/^\s*POINT_VALUE_RP\s*=\s*["\']?(\d+)["\']?\s*$/m', (string) file_get_contents(dirname(__DIR__) . '/.env'), $m)) {
        $v = $m[1];
    }
    $n = (int) $v;
    return $n > 0 ? $n : 2000;
}

// ── Resolusi token dari template (bila konteksnya diketahui) ─────────
$token = null;
$templateName = null;

try {
    $sql = 'SELECT t.id, t.name, t.status, t.token_package_id,
                   tk.id AS tk_id, tk.name AS tk_name, tk.token_amount, tk.cost_per_generate, tk.is_active
              FROM templates t
              LEFT JOIN token_packages tk ON tk.id = t.token_package_id
             WHERE ';
    $params = [];
    if ($templateId > 0) {
        $sql .= 't.id = :tid';
        $params[':tid'] = $templateId;
    } elseif ($layout !== '') {
        $sql .= 't.layout_key = :lay';
        $params[':lay'] = $layout;
    } else {
        $sql .= '0 = 1';
    }
    // Satu layout_key bisa punya beberapa baris; yang published didahulukan.
    $sql .= " ORDER BY (t.status = 'published') DESC, t.id ASC LIMIT 1";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();

    if ($row) {
        $templateName = (string) $row['name'];
        // Template yang di-draft / diarsipkan admin tidak boleh dipakai generate.
        if ((string) $row['status'] !== 'published') {
            json_fail("Template \"{$templateName}\" sedang tidak tersedia. Pilih template lain.", 403);
        }
        if ($row['tk_id'] !== null) {
            $token = [
                'id'                => (int) $row['tk_id'],
                'name'              => (string) $row['tk_name'],
                'token_amount'      => (int) $row['token_amount'],
                'cost_per_generate' => (int) $row['cost_per_generate'],
                'is_active'         => (int) $row['is_active'] === 1,
            ];
        }
    }
} catch (PDOException $e) {
    // Tabel token belum dimigrasi — lanjut tanpa batas token.
    $token = null;
}

// Token nonaktif = template diblokir untuk generate baru.
if ($token !== null && !$token['is_active']) {
    json_fail(
        "Template \"{$templateName}\" memakai token \"{$token['name']}\" yang sedang nonaktif. "
        . 'Pilih template lain atau hubungi admin.',
        403
    );
}

// ── Hitung poin yang dipotong ────────────────────────────────────────
$cost = 1;
if ($token !== null) {
    $rupiah = $token['cost_per_generate'];
    $cost   = $rupiah <= 0 ? 0 : max(1, (int) ceil($rupiah / point_value_rp()));
}

// ── Kurangi poin secara atomik (cegah minus / double-spend) ──────────
if ($cost > 0) {
    $stmt = $pdo->prepare('UPDATE users SET points = points - ? WHERE id = ? AND points >= ?');
    $stmt->execute([$cost, $userId, $cost]);

    if ($stmt->rowCount() !== 1) {
        json_fail(
            $cost > 1
                ? "Poin tidak cukup: template ini butuh {$cost} poin per generate. Silakan top up untuk melanjutkan."
                : 'Token Anda habis. Silakan lakukan top up untuk melanjutkan.',
            402
        );
    }
}

// Catat riwayat pemakaian beserta token & biaya yang berlaku.
$desc = $cost > 0 ? 'Generate 1 dokumen' : 'Generate 1 dokumen (gratis)';
if ($token !== null) {
    $desc .= " — token {$token['name']} (Rp " . number_format($token['cost_per_generate'], 0, ',', '.') . "/generate = {$cost} poin)";
} elseif ($templateName !== null) {
    $desc .= " — template {$templateName}";
}

if ($cost > 0) {
    try {
        $pdo->prepare(
            "INSERT INTO point_transactions (user_id, type, points, description) VALUES (?, 'usage', ?, ?)"
        )->execute([$userId, -$cost, mb_substr($desc, 0, 255)]);
    } catch (PDOException $e) {
        // Tabel point_transactions belum ada (migrasi belum dijalankan) — abaikan.
    }
}

$stmt = $pdo->prepare('SELECT points FROM users WHERE id = ?');
$stmt->execute([$userId]);
$points = (int) ($stmt->fetch()['points'] ?? 0);

$response = [
    'points'  => $points,
    'spent'   => $cost,
    'message' => $cost > 0 ? "{$cost} poin digunakan untuk generate." : 'Generate gratis, tidak ada poin yang dipotong.',
];
if ($token !== null) {
    $response['token'] = $token;
}

json_response(true, $response);
