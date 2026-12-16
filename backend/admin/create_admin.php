<?php
/**
 * Buat atau jadikan akun admin lewat TERMINAL (bukan lewat web).
 *
 *   php backend/admin/create_admin.php email@anda.com ["Nama Lengkap"]
 *
 * Password dibaca dari prompt (tidak ditampilkan). Minimal 10 karakter.
 * Bila email sudah terdaftar, akun itu dijadikan admin dan password-nya diganti.
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../helpers.php';

$email = strtolower(trim($argv[1] ?? ''));
$name  = trim($argv[2] ?? 'Admin jagoCV');
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Pemakaian: php backend/admin/create_admin.php email@anda.com [\"Nama\"]\n");
    exit(1);
}

fwrite(STDOUT, 'Password admin (min. 10 karakter): ');
system('stty -echo 2>/dev/null');
$pass = rtrim((string) fgets(STDIN), "\r\n");
system('stty echo 2>/dev/null');
fwrite(STDOUT, "\n");
if (strlen($pass) < 10) {
    fwrite(STDERR, "Password terlalu pendek.\n");
    exit(1);
}

$hash = password_hash($pass, PASSWORD_BCRYPT);
$pdo  = db();
$row  = $pdo->prepare('SELECT id FROM users WHERE email = ?');
$row->execute([$email]);
$id = $row->fetchColumn();

if ($id) {
    $pdo->prepare("UPDATE users SET is_admin = 1, status = 'active', password_hash = ? WHERE id = ?")
        ->execute([$hash, (int) $id]);
    fwrite(STDOUT, "Akun $email dijadikan admin & password diperbarui.\n");
} else {
    $parts = explode(' ', $name, 2);
    $pdo->prepare(
        "INSERT INTO users (first_name, last_name, email, password_hash, role, plan, auth_provider, points, is_new_user, is_admin, status)
         VALUES (?, ?, ?, ?, 'Super Admin', 'free', 'local', 0, 0, 1, 'active')"
    )->execute([$parts[0], $parts[1] ?? '', $email, $hash]);
    fwrite(STDOUT, "Admin $email dibuat.\n");
}
