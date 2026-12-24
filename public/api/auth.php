<?php
/**
 * 用户注册 / 登录 / 退出接口（Bluehost 共享主机 PHP 8+）
 */
declare(strict_types=1);

require_once __DIR__ . '/db.php';
kotoba_apply_cors();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    kotoba_json(405, ['ok' => false, 'message' => '仅支持 POST 请求']);
}

$action = $_GET['action'] ?? '';
$body = kotoba_read_json_body();
$pdo = kotoba_db();

if ($action === 'logout') {
    $token = kotoba_get_bearer_token();
    if ($token !== '') {
        $stmt = $pdo->prepare('DELETE FROM sync_tokens WHERE token_hash = :hash');
        $stmt->execute([':hash' => hash('sha256', $token)]);
    }
    kotoba_json(200, ['ok' => true, 'message' => '已退出云端账号']);
}

$email = strtolower(trim((string)($body['email'] ?? '')));
$password = (string)($body['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    kotoba_json(400, ['ok' => false, 'message' => '请输入有效的邮箱地址']);
}
if (strlen($password) < 6 || strlen($password) > 128) {
    kotoba_json(400, ['ok' => false, 'message' => '密码长度需在 6 至 128 位之间']);
}

function kotoba_issue_token(PDO $pdo, int $userId): string {
    $token = bin2hex(random_bytes(32));
    $hash = hash('sha256', $token);
    $stmt = $pdo->prepare(
        'INSERT INTO sync_tokens (user_id, token_hash, expires_at) VALUES (:uid, :hash, DATE_ADD(NOW(), INTERVAL 30 DAY))'
    );
    $stmt->execute([':uid' => $userId, ':hash' => $hash]);
    return $token;
}

if ($action === 'register') {
    $displayName = trim((string)($body['displayName'] ?? ''));
    if ($displayName === '') {
        $displayName = explode('@', $email)[0];
    }
    $displayName = mb_substr($displayName, 0, 40);

    $check = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $check->execute([':email' => $email]);
    if ($check->fetch()) {
        kotoba_json(409, ['ok' => false, 'message' => '该邮箱已注册，请直接登录']);
    }

    $hash = password_hash($password, PASSWORD_BCRYPT);
    $ins = $pdo->prepare(
        'INSERT INTO users (email, password_hash, display_name) VALUES (:email, :hash, :name)'
    );
    $ins->execute([':email' => $email, ':hash' => $hash, ':name' => $displayName]);
    $userId = (int)$pdo->lastInsertId();
    $token = kotoba_issue_token($pdo, $userId);

    kotoba_json(201, [
        'ok' => true,
        'token' => $token,
        'user' => ['id' => $userId, 'email' => $email, 'displayName' => $displayName],
        'message' => '注册成功，已连接云端',
    ]);
}

if ($action === 'login') {
    $stmt = $pdo->prepare('SELECT id, email, password_hash, display_name FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, (string)$user['password_hash'])) {
        kotoba_json(401, ['ok' => false, 'message' => '邮箱或密码错误']);
    }

    $token = kotoba_issue_token($pdo, (int)$user['id']);
    kotoba_json(200, [
        'ok' => true,
        'token' => $token,
        'user' => [
            'id' => (int)$user['id'],
            'email' => $user['email'],
            'displayName' => $user['display_name'],
        ],
        'message' => '登录成功',
    ]);
}

kotoba_json(400, ['ok' => false, 'message' => '未知操作']);
