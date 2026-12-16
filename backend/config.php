<?php
/**
 * Konfigurasi database & CORS untuk API jagoCV.
 * Sesuaikan kredensial dengan XAMPP/phpMyAdmin Anda (default XAMPP: root, tanpa password).
 */

declare(strict_types=1);

// ── Kredensial MySQL (default XAMPP) ────────────────────────────────
const DB_HOST = '127.0.0.1';
const DB_PORT = 3306;
const DB_NAME = 'jagocv';
const DB_USER = 'root';
const DB_PASS = '';

// ── Secret untuk menandatangani token sesi ─────────────────────────
// Urutan sumber: environment variable APP_JWT_SECRET → baris APP_JWT_SECRET
// di file .env → file backend/.jwt_secret (dibuat otomatis, acak, di-gitignore).
// TIDAK ADA nilai bawaan yang tertanam di kode, sehingga token admin tidak
// bisa dipalsukan dari kode sumber. Mengganti secret = semua sesi login keluar.
function load_jwt_secret(): string
{
    $env = getenv('APP_JWT_SECRET');
    if (is_string($env) && strlen($env) >= 32) {
        return $env;
    }
    $envFile = dirname(__DIR__) . '/.env';
    if (is_readable($envFile)
        && preg_match('/^\s*APP_JWT_SECRET\s*=\s*["\']?([^\s"\']{32,})["\']?\s*$/m', (string) file_get_contents($envFile), $m)) {
        return $m[1];
    }
    $file = __DIR__ . '/.jwt_secret';
    if (is_readable($file)) {
        $v = trim((string) file_get_contents($file));
        if (strlen($v) >= 32) {
            return $v;
        }
    }
    $v = bin2hex(random_bytes(32));
    if (@file_put_contents($file, $v, LOCK_EX) === false) {
        http_response_code(500);
        header('Content-Type: application/json');
        echo json_encode(['ok' => false, 'message' => 'APP_JWT_SECRET belum diatur dan backend/.jwt_secret tidak bisa ditulis.']);
        exit;
    }
    @chmod($file, 0600);
    return $v;
}
define('APP_JWT_SECRET', load_jwt_secret());

// ── CORS: izinkan Vite dev server & frontend lain ───────────────────
$allowed_origins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost',       // UI dibuka langsung via Apache/XAMPP
    'http://127.0.0.1',
];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, $allowed_origins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
// WAJIB mengizinkan Authorization (token Bearer) & Content-Type —
// tanpa ini browser memblokir semua request ber-token (CORS preflight).
header('Access-Control-Allow-Headers: ' . (
    $_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'] ?? 'Content-Type, Authorization'
));

// Jawab preflight langsung
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

/**
 * Koneksi PDO ke MySQL. Script akan berhenti dengan pesan JSON bila gagal.
 */
function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        header('Content-Type: application/json');
        echo json_encode([
            'ok'      => false,
            'message' => 'Gagal terhubung ke database. Pastikan MySQL menyala dan database "jagocv" sudah diimpor lewat phpMyAdmin.',
        ]);
        exit;
    }

    return $pdo;
}
