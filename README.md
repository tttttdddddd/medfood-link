# 银安药伴（medfood-link）

面向家庭用药的科普与提醒原型：药品说明书分人群解读、药食冲突 / 食食相克自查、用药提醒与家人绑定、补充建议提交后台审核。

## 技术栈

- 后端：Flask 3 + Flask-SQLAlchemy，数据库默认 SQLite（可切换 MySQL）
- 前端：原生 HTML / CSS / JavaScript，无框架
- 生产部署：Gunicorn + Nginx 反向代理 + systemd 托管，日志按天轮转，数据库定时备份

## 本地运行

```bash
# 1. 进入项目目录，创建虚拟环境（已提供 venv 可跳过）
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# 2. 安装依赖
pip install -r requirements.txt

# 3. 启动（开发模式；生产请用 Gunicorn，见部署手册）
python app.py
```

访问 http://127.0.0.1:5000/ 。首次启动自动建表并写入示例规则数据。

## 线上演示地址（阿里云 ECS）

`https://121.41.85.24.sslip.io/`

- 免费通配域名指向 ECS 公网 IP `121.41.85.24`（华东1·杭州）；
- 当前为自签证书，浏览器提示“不安全”时点「高级 → 继续前往」即可，仅用于课程演示。

## 目录结构

```
medfood-link/
├── app.py                  # 后端入口：路由、模型、冲突规则、短信与验证码
├── requirements.txt        # Python 依赖
├── .env.example            # 环境变量示例（复制为 .env 填写，禁止提交真实值）
├── templates/               # 页面模板
├── static/                  # 前端静态资源（css/js）
├── instance/                # 本地 SQLite 数据库（已被 .gitignore 排除）
├── logs/                   # 应用运行日志（已被 .gitignore 排除）
├── backups/                # 数据库备份归档（已被 .gitignore 排除）
└── deploy/                  # 部署与运维配置
    ├── yaoban.service       # systemd 服务（Gunicorn）
    ├── nginx-yaoban.conf   # Nginx 反代与 HTTPS 站点配置
    ├── logrotate-yaoban    # 日志轮转规则
    ├── backup_db.sh        # 数据库每日备份脚本
    └── restore_db.sh       # 数据库恢复脚本
```

## 部署到阿里云 ECS

完整步骤见 [docs/部署手册.md](docs/部署手册.md)：实例与网络、安全组、SSH 加固、Gunicorn + Nginx、SSL 证书与 HTTPS、日志轮转、定时备份与恢复演练、域名解析与备案说明。

## 安全与合规说明

- 数据库访问全部走 SQLAlchemy ORM 参数化查询，无裸 SQL 拼接，防注入。
- 前端“本机账户”密码在浏览器端用 PBKDF2 加盐哈希，口令不经过服务端、不落库。
- 生产环境默认关闭调试（`FLASK_DEBUG=0`），响应带安全头（CSP、X-Frame-Options、X-Content-Type-Options、Referrer-Policy）。
- 短信 / 云服务凭证全部从环境变量读取，代码内不硬编码密钥。

## Git 分支

- `main`：可发布版本；`dev`：开发分支，功能在 dev 完成并自测后合并回 main。