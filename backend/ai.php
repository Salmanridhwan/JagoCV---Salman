<?php
/**
 * POST /backend/ai.php  (butuh token login)
 * Body: { task: "improve"|"translate"|"score"|"typos", data: {...CV}, instruction?: string, lang?: "id"|"en" }
 * Memanggil Gemini memakai GEMINI_API_KEY dari .env (atau environment variable).
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    json_fail('Metode harus POST.', 405);
}
require_user();

function gemini_key(): string
{
    $key = getenv('GEMINI_API_KEY') ?: '';
    if ($key === '') {
        $envFile = dirname(__DIR__) . '/.env';
        if (is_readable($envFile)) {
            foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
                if (preg_match('/^\s*GEMINI_API_KEY\s*=\s*"?([^"\s#]+)"?/', $line, $m)) {
                    $key = $m[1];
                }
            }
        }
    }
    return $key;
}

$key = gemini_key();
if ($key === '' || str_starts_with($key, 'MY_') || str_contains($key, 'GEMINI_API_KEY')) {
    json_fail('Layanan AI belum diaktifkan: isi GEMINI_API_KEY di file .env, lalu coba lagi.', 503);
}

$body = json_body();
$task = (string) ($body['task'] ?? '');
$data = $body['data'] ?? null;
if (!is_array($data)) {
    json_fail('Data dokumen tidak valid.');
}
$instruction = mb_substr(trim((string) ($body['instruction'] ?? '')), 0, 500);
$lang = ($body['lang'] ?? 'id') === 'en' ? 'English' : 'Bahasa Indonesia';

// Foto tidak perlu dikirim ke AI.
unset($data['photo_data_url']);
$cv = json_encode($data, JSON_UNESCAPED_UNICODE);

switch ($task) {
    case 'improve':
        $prompt = "Perbaiki isi CV berikut agar lebih profesional, ringkas, berorientasi dampak, dan ramah ATS. "
            . "JANGAN menambah fakta, angka, atau pengalaman yang tidak ada. Pertahankan bahasa aslinya. "
            . ($instruction !== '' ? "Instruksi tambahan dari pengguna: {$instruction}. " : '')
            . "Kembalikan JSON dengan struktur yang SAMA PERSIS dengan input (semua kunci dan jumlah item sama), hanya teks yang diperbaiki.\n\nCV:\n{$cv}";
        break;
    case 'translate':
        $prompt = "Terjemahkan seluruh teks CV berikut ke {$lang}. Jangan ubah nama orang, perusahaan, institusi, email, URL, tanggal, dan nilai field angka/boolean. "
            . "Kembalikan JSON dengan struktur yang SAMA PERSIS dengan input.\n\nCV:\n{$cv}";
        break;
    case 'score':
        $prompt = "Nilai CV berikut dari sisi keterbacaan oleh sistem ATS dan kualitas isi. Jawab dalam Bahasa Indonesia sebagai JSON: "
            . '{"score": angka 0-100, "strengths": [string], "issues": [string], "suggestions": [string]} '
            . "(maksimal 5 item per daftar, kalimat singkat).\n\nCV:\n{$cv}";
        break;
    case 'typos':
        $prompt = "Cari salah ketik, salah ejaan, dan kesalahan tata bahasa pada teks CV berikut. Abaikan nama orang dan istilah teknis yang lazim. "
            . 'Jawab sebagai JSON: {"issues": [{"text": "kata/frasa salah", "suggestion": "perbaikan", "where": "bagian CV"}]}. '
            . "Jika tidak ada, kembalikan daftar kosong.\n\nCV:\n{$cv}";
        break;
    case 'edit_doc':
        $kind = (string) ($body['kind'] ?? '');
        if ($instruction === '') {
            json_fail('Tulis instruksi untuk AI terlebih dahulu.');
        }
        if ($kind === 'resume') {
            $rules = "Ini data RESUME VISUAL. Kunci teks: full_name, target_role, summary, location, website, linkedin, email, phone; "
                . "array experiences, education, projects, skills (boleh dipertajam tapi jumlah item JANGAN diubah); "
                . "theme = angka 0-5: 0 Prisma Modern (indigo), 1 Dua Kolom Klasik (abu gelap), 2 Mode Gelap Kreatif (ungu gelap), "
                . "3 Grid Portofolio (hijau/emerald), 4 Banner Korporat (biru), 5 Timeline Akademik (teal).";
        } elseif ($kind === 'portfolio') {
            $rules = "Ini data PORTOFOLIO WEB. Kunci teks: full_name, target_role, bio, about, location, emoji, array links/projects/experiences/education/skills "
                . "(jumlah item JANGAN diubah); layout = angka 0-5: 0 Bento Gelap, 1 Linktree Neon, 2 Standar Klasik, 3 Dev Terminal, 4 Editorial Serif, 5 Aura Kaca; "
                . "accent = salah satu dari #10b981 (hijau), #3b82f6 (biru), #6366f1 (indigo), #64748b (abu), #f43f5e (merah muda), #f59e0b (kuning); "
                . "font = modern | elegant | tech | playful. Jangan ubah slug.";
        } else {
            json_fail('Jenis dokumen tidak dikenal.');
        }
        $prompt = "Kamu asisten pengedit dokumen. {$rules} "
            . "Terapkan permintaan pengguna ke data. JANGAN menambah fakta/angka/pengalaman yang tidak ada. "
            . "Jika permintaan tidak bisa dilakukan dengan kunci di atas (mis. menambah blok atau bagian baru), JANGAN ubah data dan jelaskan di reply dengan bahasa awam (jangan menyebut istilah teknis seperti kunci atau struktur data; katakan fitur itu belum tersedia). "
            . 'Jawab JSON: {"reply": "1-2 kalimat Bahasa Indonesia tentang apa yang diubah", "data": <objek data lengkap dengan struktur SAMA seperti input>}. '
            . "Permintaan pengguna: {$instruction}\n\nData:\n{$cv}";
        break;
    default:
        json_fail('Tugas AI tidak dikenal.');
}

$payload = json_encode([
    'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
    'generationConfig' => ['responseMimeType' => 'application/json', 'temperature' => 0.4],
]);

$ch = curl_init('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $payload,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-goog-api-key: ' . $key],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 60,
]);
$raw = curl_exec($ch);
$http = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($raw === false || $http !== 200) {
    error_log('ai.php: Gemini HTTP ' . $http . ' ' . substr((string) $raw, 0, 300));
    json_fail('Layanan AI sedang tidak tersedia. Coba lagi sebentar lagi.', 502);
}

$resp = json_decode($raw, true);
$text = $resp['candidates'][0]['content']['parts'][0]['text'] ?? '';
$result = json_decode($text, true);
if (!is_array($result)) {
    json_fail('Jawaban AI tidak bisa dibaca. Coba lagi.', 502);
}

json_response(true, ['result' => $result]);
