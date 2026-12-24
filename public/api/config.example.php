<?php
/**
 * Bluehost MySQL 配置文件模板
 * 使用方法：
 * 1. 复制本文件并重命名为 config.php（与本文件同目录 api/config.php）
 * 2. 填入你在 Bluehost cPanel -> MySQL Databases 创建的数据库信息
 * 注意：切勿将真实密码提交到公开仓库
 */
return [
    'db_host' => getenv('DB_HOST') ?: 'localhost',
    'db_name' => getenv('DB_NAME') ?: 'YOUR_BLUEHOST_DB_NAME',
    'db_user' => getenv('DB_USER') ?: 'YOUR_BLUEHOST_DB_USER',
    'db_pass' => getenv('DB_PASS') ?: 'YOUR_BLUEHOST_DB_PASS',
    // 允许调用同步接口的站点域名（留空则默认仅允许同源请求）
    'allowed_origins' => [],
];
