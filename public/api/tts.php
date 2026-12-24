<?php
/**
 * 日语自然语音代理与磁盘缓存（Bluehost 共享主机零密钥方案）
 * 首次请求拉取自然日语 MP3 并缓存至 api/tts_cache/，后续直接本地极速返回。
 */
declare(strict_types=1);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($method !== 'GET') {
    http_response_code(405);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'message' => 'Only GET allowed']);
    exit;
}

$rawQ = isset($_GET['q']) ? (string)$_GET['q'] : '';
$q = trim(preg_replace('/[\x00-\x1F\x7F]+/u', '', $rawQ) ?? '');
if ($q === '' || mb_strlen($q, 'UTF-8') > 80) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'message' => 'Invalid text length']);
    exit;
}

$engine = isset($_GET['engine']) ? (string)$_GET['engine'] : 'auto';
if (!in_array($engine, ['auto', 'google', 'youdao'], true)) {
    $engine = 'auto';
}

$cacheDir = __DIR__ . '/tts_cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}

$cacheKey = hash('sha256', $engine . '|' . $q);
$cacheFile = $cacheDir . '/' . $cacheKey . '.mp3';

function kotoba_send_mp3(string $bytes): void {
    header('Content-Type: audio/mpeg');
    header('Cache-Control: public, max-age=2592000');
    header('X-Content-Type-Options: nosniff');
    header('Content-Length: ' . strlen($bytes));
    echo $bytes;
    exit;
}

if (is_file($cacheFile) && filesize($cacheFile) > 512) {
    $cached = @file_get_contents($cacheFile);
    if (is_string($cached) && strlen($cached) > 512) {
        kotoba_send_mp3($cached);
    }
}

function kotoba_fetch_audio(string $url): ?string {
    $ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => 6,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_USERAGENT => $ua,
        ]);
        $data = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $ctype = (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
        curl_close($ch);
        if ($httpCode === 200 && is_string($data) && strlen($data) > 512) {
            if ($ctype === '' || stripos($ctype, 'audio') !== false || stripos($ctype, 'octet-stream') !== false) {
                return $data;
            }
        }
        return null;
    }

    $ctx = stream_context_create([
        'http' => [
            'method' => 'GET',
            'timeout' => 6,
            'header' => "User-Agent: {$ua}\r\n",
        ],
    ]);
    $data = @file_get_contents($url, false, $ctx);
    return (is_string($data) && strlen($data) > 512) ? $data : null;
}

$encoded = rawurlencode($q);
$sources = [];
if ($engine === 'google') {
    $sources[] = "https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q={$encoded}";
} elseif ($engine === 'youdao') {
    $sources[] = "https://dict.youdao.com/dictvoice?le=jap&audio={$encoded}";
} else {
    $sources[] = "https://dict.youdao.com/dictvoice?le=jap&audio={$encoded}";
    $sources[] = "https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q={$encoded}";
}

foreach ($sources as $url) {
    $mp3 = kotoba_fetch_audio($url);
    if ($mp3 !== null) {
        if (is_dir($cacheDir) && is_writable($cacheDir)) {
            @file_put_contents($cacheFile, $mp3, LOCK_EX);
        }
        kotoba_send_mp3($mp3);
    }
}

http_response_code(502);
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['ok' => false, 'message' => 'TTS upstream unavailable']);
