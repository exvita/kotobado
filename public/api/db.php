<?php
/**
 * PDO MySQL helper & JSON response utilities for Bluehost shared hosting
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function kotoba_config(): array {
    static $cfg = null;
    if ($cfg !== null) {
        return $cfg;
    }
    $path = __DIR__ . '/config.php';
    if (!file_exists($path)) {
        kotoba_json(503, [
            'ok' => false,
            'message' => '尚未创建 api/config.php，请参照 config.example.php 配置 Bluehost MySQL。',
        ]);
    }
    $cfg = require $path;
    return is_array($cfg) ? $cfg : [];
}

function kotoba_apply_cors(): void {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return;
    }
    $cfg = file_exists(__DIR__ . '/config.php') ? (require __DIR__ . '/config.php') : [];
    $allowed = $cfg['allowed_origins'] ?? [];
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $originHost = parse_url($origin, PHP_URL_HOST) ?: '';

    $isSameHost = ($host !== '' && strcasecmp($originHost, explode(':', $host)[0]) === 0);
    if ($isSameHost || in_array($origin, $allowed, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
        header('Access-Control-Allow-Headers: Content-Type, Authorization');
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function kotoba_json(int $status, array $payload): never {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function kotoba_db(): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $cfg = kotoba_config();
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=utf8mb4',
        $cfg['db_host'] ?? 'localhost',
        $cfg['db_name'] ?? ''
    );
    try {
        $pdo = new PDO($dsn, (string)($cfg['db_user'] ?? ''), (string)($cfg['db_pass'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        return $pdo;
    } catch (Throwable $e) {
        kotoba_json(500, ['ok' => false, 'message' => '数据库连接失败，请检查 api/config.php。']);
    }
}

function kotoba_read_json_body(): array {
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 2 * 1024 * 1024) {
        kotoba_json(413, ['ok' => false, 'message' => '请求数据过大']);
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function kotoba_get_bearer_token(): string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/Bearer\s+(\S+)/i', $header, $m)) {
        return $m[1];
    }
    return '';
}

function kotoba_require_user(PDO $pdo): array {
    $token = kotoba_get_bearer_token();
    if ($token === '') {
        kotoba_json(401, ['ok' => false, 'message' => '请先登录云端账号']);
    }
    $tokenHash = hash('sha256', $token);
    $stmt = $pdo->prepare(
        'SELECT u.id, u.email, u.display_name
         FROM sync_tokens t
         INNER JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = :hash AND t.expires_at > NOW()
         LIMIT 1'
    );
    $stmt->execute([':hash' => $tokenHash]);
    $user = $stmt->fetch();
    if (!$user) {
        kotoba_json(401, ['ok' => false, 'message' => '登录会话已过期，请重新登录']);
    }
    return $user;
}
