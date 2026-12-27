# 迷茫蓝海 · 联网版

整个世界都运行在服务器上：怪物、时间、天气、作物、村庄、委托、Boss 都由服务器统一计算，玩家用浏览器连进来。
同一时间最多 10 人（可调），所有人在同一个世界。进服务器要输密码（默认 6767），每台电脑（浏览器）自动对应一个账号，数据保存在 SQLite 里，下次打开就能接着玩。

## 目录

```
mimang-online/
├── public/index.html     主页：单人模式、双人模式、服务器三个入口
├── public/online.html    服务器世界的客户端
└── server/
    ├── server.js          服务端主程序：网页、WebSocket、数据库、世界循环
    ├── engine.js          服务端引擎：拼进游戏代码里，在服务器上运行整个世界
    ├── package.json
    └── data/mimang.db     数据库（第一次启动时自动创建）
```

## 在 Ubuntu 上部署

1. 安装 Node.js 20 或更高版本：
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs build-essential python3
   ```
   `build-essential` 和 `python3` 只在 better-sqlite3 没有现成的预编译包时才会用到。

2. 把 `mimang-online` 整个文件夹传到服务器，例如 `/opt/mimang-online`，然后：
   ```bash
   cd /opt/mimang-online/server
   npm install --omit=dev
   node server.js
   ```
   看到“服务器已启动”就可以了。用浏览器打开 `http://服务器IP:8080/` 就能玩。

3. 环境变量（都可以不设）：

   | 变量 | 默认值 | 说明 |
   |---|---|---|
   | `PORT` | `8080` | 监听端口 |
   | `HOST` | `0.0.0.0` | 监听地址，只给 nginx 用可以设成 `127.0.0.1` |
   | `DB_FILE` | `server/data/mimang.db` | SQLite 数据库文件 |
   | `PUBLIC_DIR` | `../public` | 客户端网页所在目录 |
   | `MAX_PLAYERS` | `10` | 同时在线上限 |
   | `SERVER_PASSWORD` | `6767` | 进服务器的密码，设成空字符串就不用密码 |
   | `WORLD_SEED` | 随机 | 只在第一次创建世界时使用 |

4. 用 systemd 让它开机自动运行：`/etc/systemd/system/mimang.service`
   ```ini
   [Unit]
   Description=Mimang Lanhai game server
   After=network.target

   [Service]
   WorkingDirectory=/opt/mimang-online/server
   ExecStart=/usr/bin/node server.js
   Environment=PORT=8080 HOST=127.0.0.1
   Restart=always
   RestartSec=3
   KillSignal=SIGTERM
   TimeoutStopSec=20
   User=www-data

   [Install]
   WantedBy=multi-user.target
   ```
   ```bash
   sudo chown -R www-data /opt/mimang-online/server/data   # 数据库目录要可写
   sudo systemctl daemon-reload && sudo systemctl enable --now mimang
   journalctl -u mimang -f        # 看日志
   ```
   停止或重启时服务器会先把世界和所有玩家存进数据库再退出。

5. 放在 nginx 后面（可选）：
   ```nginx
   location / {
       proxy_pass http://127.0.0.1:8080;
   }
   location /ws {
       proxy_pass http://127.0.0.1:8080/ws;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_read_timeout 3600s;
   }
   ```
   如果网页和游戏服务器不在同一个域名下，可以在网址后面加 `?ws=wss://你的域名/ws` 指定服务器地址。

## 数据库

| 表 | 内容 |
|---|---|
| `players` | 每个玩家一行：名字、玩家数据（JSON：背包、装备、生命饱食水分、位置、重生点、成就、外观、探索过的地图）、创建时间、最后保存时间、最后登录时间、登录次数 |
| `devices` | 每台电脑的编号和它对应的账号名 |
| `kv` | 世界存档：种子、时间、天数、所有改动过的格子和地板、箱子、熔炉、船、作物、村庄、委托、世界里的怪物等 |

- 玩家数据：每 5 秒客户端上报一次，服务器每 30 秒写库一次，下线时立刻写库。
- 世界：每 60 秒写库一次，关服时再写一次。
- 备份：直接复制 `mimang.db` 即可（建议先停服，或用 `sqlite3 mimang.db ".backup backup.db"`）。
- 想重开一个新世界：停服后删掉 `kv` 表里的 `mimang_lanhai_save_v1` 那一行（玩家数据会保留，但位置会回到新世界的出生点附近）。

## 状态查看

`http://服务器:8080/status` 返回在线人数、名字、天数、怪物数量和种子。

## 说明

- 账号跟着浏览器里存的编号走：换浏览器或清除网站数据会变成新账号。以前用名字登录过的电脑，第一次进来会自动认回原来的账号。同一台电脑开第二个窗口时，旧窗口会退出。
- 想把某个账号换到另一台电脑：停服后把 `devices` 表里那一行的 `pid` 改成新电脑的编号。
- 兑换码：玩家在聊天框输入码（带不带 `#` 都行）就能领东西，每个码只能用一次。码写在 `server/gifts.json` 里（只存 SHA-256），改了不用重启。
- 服务器代码更新后要重启 `server.js`，密码和自动账号才会生效。
- 背包和装备由玩家自己的浏览器计算后上报，服务器不做校验，适合朋友之间玩。
- 攻城夜目前在联网版里不会触发（它原本是守“房主的床”）。
