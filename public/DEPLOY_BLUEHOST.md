# ことば道 · Bluehost 共享主机一键部署指南

所有可部署文件已全部打包在当前 `dist/` 目录内，只需整体上传即可使用。

## 1. 纯前端离线版（最快，5 分钟上线）
1. 登录 Bluehost cPanel → 打开 **File Manager**。
2. 进入 `public_html/`（或你指定的子目录，如 `public_html/jp/`）。
3. 将 `dist/` 文件夹内的**所有内容**（包含隐藏文件 `.htaccess`）上传到该目录。
4. 确保站点已开启免费 SSL（HTTPS），浏览器访问即可离线安装 PWA 并使用全部 25 课单词闯关与本地存储。

## 2. 启用 Bluehost PHP + MySQL 跨设备云同步（可选）
1. 在 Bluehost cPanel → **MySQL Databases** 创建一个数据库和用户，并授予全部权限。
2. 打开 **phpMyAdmin**，选中新建数据库，导入 `dist/sql/schema.sql`。
3. 在服务器上进入 `api/` 目录，复制 `config.example.php` 为 `config.php`，填入数据库名、用户名和密码。
4. 打开网站 → 进入「设置」→「Bluehost 云端同步」注册账号并点击双向同步即可（默认接口地址为 `./api`）。

> 提示：`api/config.php`、`api/db.php` 与 `sql/` 已被 `.htaccess` 禁止外部直接访问。若你将网站部署在子目录（如 `/jp/`），建议将 `manifest.webmanifest` 中的 `start_url` 与 `scope` 保持 `./`（已默认使用相对路径）。
