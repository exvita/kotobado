<?php
/**
 * 双向增量云同步接口（基于每词 updatedAt 时间戳合并）
 */
declare(strict_types=1);

require_once __DIR__ . '/db.php';
kotoba_apply_cors();

$pdo = kotoba_db();
$user = kotoba_require_user($pdo);
$userId = (int)$user['id'];

function kotoba_load_remote_state(PDO $pdo, int $userId): ?array {
    $stmt = $pdo->prepare('SELECT payload_json FROM user_sync_state WHERE user_id = :uid LIMIT 1');
    $stmt->execute([':uid' => $userId]);
    $row = $stmt->fetch();
    if (!$row || empty($row['payload_json'])) {
        return null;
    }
    $decoded = json_decode((string)$row['payload_json'], true);
    return is_array($decoded) ? $decoded : null;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
    kotoba_json(200, ['ok' => true, 'state' => kotoba_load_remote_state($pdo, $userId)]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    kotoba_json(405, ['ok' => false, 'message' => '仅支持 GET/POST 请求']);
}

$body = kotoba_read_json_body();
$incoming = $body['state'] ?? null;
if (!is_array($incoming)) {
    kotoba_json(400, ['ok' => false, 'message' => '缺少有效的同步数据']);
}

$remote = kotoba_load_remote_state($pdo, $userId) ?? [];

// Per-word timestamp conflict resolution
$mergedProgress = is_array($remote['progress'] ?? null) ? $remote['progress'] : [];
foreach (($incoming['progress'] ?? []) as $wordId => $lp) {
    if (!is_array($lp)) continue;
    $rp = $mergedProgress[$wordId] ?? null;
    if (!is_array($rp) || ((int)($lp['updatedAt'] ?? 0) >= (int)($rp['updatedAt'] ?? 0))) {
        $mergedProgress[$wordId] = $lp;
    }
}

$mergedDaily = is_array($remote['dailyStats'] ?? null) ? $remote['dailyStats'] : [];
foreach (($incoming['dailyStats'] ?? []) as $date => $ld) {
    if (!is_array($ld)) continue;
    $rd = $mergedDaily[$date] ?? [];
    $mergedDaily[$date] = [
        'date' => (string)$date,
        'newWords' => max((int)($ld['newWords'] ?? 0), (int)($rd['newWords'] ?? 0)),
        'reviewed' => max((int)($ld['reviewed'] ?? 0), (int)($rd['reviewed'] ?? 0)),
        'correct' => max((int)($ld['correct'] ?? 0), (int)($rd['correct'] ?? 0)),
        'wrong' => max((int)($ld['wrong'] ?? 0), (int)($rd['wrong'] ?? 0)),
        'studySeconds' => max((int)($ld['studySeconds'] ?? 0), (int)($rd['studySeconds'] ?? 0)),
    ];
}

$merged = [
    'progress' => $mergedProgress,
    'dailyStats' => $mergedDaily,
    'modeStats' => $incoming['modeStats'] ?? ($remote['modeStats'] ?? new stdClass()),
    'lessonClears' => $incoming['lessonClears'] ?? ($remote['lessonClears'] ?? new stdClass()),
    'errorTagStats' => $incoming['errorTagStats'] ?? ($remote['errorTagStats'] ?? new stdClass()),
    'streakDays' => max((int)($incoming['streakDays'] ?? 0), (int)($remote['streakDays'] ?? 0)),
    'lastActiveDate' => max((string)($incoming['lastActiveDate'] ?? ''), (string)($remote['lastActiveDate'] ?? '')),
    'settings' => $incoming['settings'] ?? ($remote['settings'] ?? new stdClass()),
];

$json = json_encode($merged, JSON_UNESCAPED_UNICODE);
$upsert = $pdo->prepare(
    'INSERT INTO user_sync_state (user_id, payload_json, updated_at)
     VALUES (:uid, :json, NOW())
     ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), updated_at = NOW()'
);
$upsert->execute([':uid' => $userId, ':json' => $json]);

kotoba_json(200, ['ok' => true, 'state' => $merged, 'message' => '云端同步成功']);
