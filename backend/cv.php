<?php
/**
 * POST /backend/cv.php
 * Simpan CV hasil generate (form manual) ke database MySQL/phpMyAdmin.
 * Body JSON: { full_name, target_role, email, ... } (lihat CvFormData di frontend)
 * Header   : Authorization: Bearer <token>
 *
 * GET /backend/cv.php
 * Mengembalikan daftar dokumen CV milik user yang sedang login.
 *
 * Endpoint draft per-akun (?draft=1) — menggantikan localStorage:
 *   GET    /backend/cv.php?draft=1  → { ok, draft: <payload|null> }
 *   POST   /backend/cv.php?draft=1  → simpan/upsert draft milik user login
 *   DELETE /backend/cv.php?draft=1  → hapus draft user login
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'POST' && $method !== 'GET' && $method !== 'DELETE') {
    json_fail('Metode harus POST, GET, atau DELETE.', 405);
}

$user = require_user();

// Jenis dokumen: ?type=cv (default) | resume | portfolio
$TYPE_MAP = ['cv' => 'ATS CV', 'resume' => 'Visual Resume', 'portfolio' => 'Web Portfolio'];
$docType = $TYPE_MAP[(string) ($_GET['type'] ?? 'cv')] ?? 'ATS CV';
$userId = (int) $user['id'];

/** Tautan kustom portofolio harus unik antar akun. */
function slug_taken_by_other(int $userId, string $slug, int $exceptDocId = 0): bool
{
    if ($slug === '') {
        return false;
    }
    $q = db()->prepare(
        'SELECT 1 FROM documents d JOIN document_details dd ON dd.document_id = d.id
         WHERE d.type = "Web Portfolio" AND d.user_id <> ? AND d.id <> ?
           AND JSON_UNQUOTE(JSON_EXTRACT(dd.payload, "$.slug")) = ? LIMIT 1'
    );
    $q->execute([$userId, $exceptDocId, $slug]);
    return (bool) $q->fetch();
}

// ══ DRAFT CV PER AKUN (?draft=1) ═══════════════════════════════════
if (isset($_GET['draft'])) {
    if ($method === 'GET') {
        try {
            $stmt = db()->prepare('SELECT payload FROM cv_drafts WHERE user_id = ?');
            $stmt->execute([$userId]);
            $row = $stmt->fetch();
        } catch (PDOException $e) {
            // Tabel cv_drafts belum ada (migrasi belum dijalankan).
            error_log('cv.php draft GET: ' . $e->getMessage());
            json_response(true, ['draft' => null]);
        }
        $payload = $row ? json_decode((string) $row['payload'], true) : null;
        json_response(true, ['draft' => is_array($payload) ? $payload : null]);
    }

    if ($method === 'POST') {
        $body = json_body();
        if (!isset($body['full_name'])) {
            json_fail('Payload draft tidak valid.');
        }
        try {
            // Upsert: satu baris draft per user (user_id unik).
            $stmt = db()->prepare(
                'INSERT INTO cv_drafts (user_id, payload) VALUES (?, ?)
                 ON DUPLICATE KEY UPDATE payload = VALUES(payload)'
            );
            $stmt->execute([$userId, json_encode($body, JSON_UNESCAPED_UNICODE)]);
        } catch (PDOException $e) {
            error_log('cv.php draft POST: ' . $e->getMessage());
            json_fail('Gagal menyimpan draft. Pastikan tabel cv_drafts sudah dibuat.', 500);
        }
        json_response(true, ['message' => 'Draft tersimpan.']);
    }

    // DELETE
    try {
        db()->prepare('DELETE FROM cv_drafts WHERE user_id = ?')->execute([$userId]);
    } catch (PDOException $e) {
        error_log('cv.php draft DELETE: ' . $e->getMessage());
    }
    json_response(true, ['message' => 'Draft dihapus.']);
}

// ══ DOKUMEN CV (GET daftar / POST simpan) ═══════════════════════════

if ($method === 'GET' && isset($_GET['slugcheck'])) {
    $sc = strtolower(preg_replace('/[^a-zA-Z0-9_-]/', '', (string) $_GET['slugcheck']) ?? '');
    json_response(true, ['taken' => slug_taken_by_other($userId, $sc)]);
}

if ($method === 'GET' && isset($_GET['id'])) {
    // Detail satu CV milik user (beserta payload form) — untuk buka/edit/unduh.
    $stmt = db()->prepare(
        'SELECT d.id, d.doc_code, d.title, d.type, d.status, dd.payload
         FROM documents d
         LEFT JOIN document_details dd ON dd.document_id = d.id
         WHERE d.id = ? AND d.user_id = ?'
    );
    $stmt->execute([(int) $_GET['id'], $userId]);
    $row = $stmt->fetch();
    if (!$row) {
        json_fail('Dokumen tidak ditemukan.', 404);
    }
    $payload = $row['payload'] ? json_decode((string) $row['payload'], true) : null;
    unset($row['payload']);
    json_response(true, ['document' => $row, 'payload' => is_array($payload) ? $payload : null]);
}

if ($method === 'GET') {
    // Daftar CV milik user (metadata saja, tanpa payload besar).
    $stmt = db()->prepare(
        'SELECT d.id, d.doc_code, d.title, d.type, d.status, d.created_at, d.updated_at
         FROM documents d
         WHERE d.user_id = ?
         ORDER BY d.created_at DESC
         LIMIT 50'
    );
    $stmt->execute([$userId]);

    json_response(true, ['documents' => $stmt->fetchAll()]);
}

if ($method === 'DELETE') {
    // Hapus CV milik user (document_details ikut terhapus via ON DELETE CASCADE).
    $id = (int) ($_GET['id'] ?? 0);
    if ($id <= 0) {
        json_fail('ID dokumen tidak valid.');
    }
    $stmt = db()->prepare('DELETE FROM documents WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $userId]);
    if ($stmt->rowCount() === 0) {
        json_fail('Dokumen tidak ditemukan.', 404);
    }
    json_response(true, ['message' => 'Dokumen dihapus.']);
}

// ── POST ?update=ID: perbarui isi dokumen milik sendiri ─────────────
if (isset($_GET['update'])) {
    $upId = (int) $_GET['update'];
    $own = db()->prepare('SELECT id FROM documents WHERE id = ? AND user_id = ?');
    $own->execute([$upId, $userId]);
    if (!$own->fetch()) {
        json_fail('Dokumen tidak ditemukan.', 404);
    }
    $upBody = json_body();
    if (field_str($upBody, 'full_name') === '') {
        json_fail('Nama lengkap wajib diisi.');
    }
    if ($docType === 'Web Portfolio' && slug_taken_by_other($userId, strtolower(field_str($upBody, 'slug')), $upId)) {
        json_fail('Tautan kustom sudah dipakai akun lain. Ganti dengan yang lain.', 409);
    }
    db()->prepare(
        'INSERT INTO document_details (document_id, payload) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE payload = VALUES(payload)'
    )->execute([$upId, json_encode($upBody, JSON_UNESCAPED_UNICODE)]);
    db()->prepare('UPDATE documents SET updated_at = NOW() WHERE id = ?')->execute([$upId]);
    json_response(true, ['message' => 'Dokumen diperbarui.']);
}

// ── POST: simpan CV baru ─────────────────────────────────────────────
$body       = json_body();
$fullName   = field_str($body, 'full_name');
$targetRole = field_str($body, 'target_role');
$email      = strtolower(field_str($body, 'email'));

if ($fullName === '') {
    json_fail('Nama lengkap wajib diisi.');
}
if ($email !== '' && !valid_email($email)) {
    json_fail('Format email pada data CV tidak valid.');
}

if ($docType === 'Web Portfolio' && slug_taken_by_other($userId, strtolower(field_str($body, 'slug')))) {
    json_fail('Tautan kustom sudah dipakai akun lain. Ganti dengan yang lain.', 409);
}

// Buat doc_code unik, cth: DOC-8012 (retry bila tabrakan).
$docCode = '';
for ($i = 0; $i < 5; $i++) {
    $candidate = 'DOC-' . str_pad((string) random_int(0, 9999), 4, '0', STR_PAD_LEFT);
    $check = db()->prepare('SELECT 1 FROM documents WHERE doc_code = ?');
    $check->execute([$candidate]);
    if (!$check->fetch()) {
        $docCode = $candidate;
        break;
    }
}
if ($docCode === '') {
    json_fail('Gagal membuat kode dokumen. Coba lagi.', 500);
}

$title = $fullName . ($targetRole !== '' ? ' — ' . $targetRole : '');

try {
    db()->beginTransaction();

    // 1. Metadata dokumen (tabel documents sudah ada dari jagocv.sql).
    $stmt = db()->prepare(
        'INSERT INTO documents (user_id, doc_code, title, type, status)
         VALUES (?, ?, ?, ?, "Selesai")'
    );
    $stmt->execute([(int) $user['id'], $docCode, $title, $docType]);
    $documentId = (int) db()->lastInsertId();

    // 2. Payload lengkap form (butuh tabel document_details — jalankan
    //    database/cv_feature.sql di phpMyAdmin bila belum ada).
    try {
        $stmt = db()->prepare('INSERT INTO document_details (document_id, payload) VALUES (?, ?)');
        $stmt->execute([$documentId, json_encode($body, JSON_UNESCAPED_UNICODE)]);
    } catch (PDOException $e) {
        // Tabel document_details belum ada → CV tetap tersimpan (metadata),
        // namun detail form tidak. Jangan gagalkan seluruh request.
        error_log('cv.php: document_details gagal — ' . $e->getMessage());
    }

    db()->commit();
} catch (PDOException $e) {
    if (db()->inTransaction()) {
        db()->rollBack();
    }
    error_log('cv.php: ' . $e->getMessage());
    json_fail('Gagal menyimpan CV ke database. Pastikan MySQL menyala.', 500);
}

json_response(true, [
    'message'  => 'CV berhasil disimpan ke database.',
    'document' => [
        'id'      => $documentId,
        'doc_code' => $docCode,
        'title'   => $title,
        'type'    => $docType,
        'status'  => 'Selesai',
    ],
]);
