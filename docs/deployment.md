# 开服与联机

## 在 VPS 上开服

在装有 Git 和 Docker 的服务器上运行以下命令。

```sh
git clone https://github.com/DayuGuo/bubble-arcade.git
cd bubble-arcade
docker build -t bubble-arcade .
docker run -d --name bubble-arcade --restart unless-stopped -p 4173:4173 bubble-arcade
```

在云防火墙和主机防火墙中开放 TCP 4173。用手机流量打开 `http://服务器公网IP:4173/`，即可检查外网能否进入大厅。用 `docker logs bubble-arcade` 查看日志。

## 使用域名和 HTTPS

如果在同一台 VPS 上用 Caddy 反向代理，把游戏子域名的 DNS 记录指向 VPS，开放 TCP 80 和 443。首次启动容器时，将端口参数换成 `-p 127.0.0.1:4173:4173`。将自己的域名写入下面的 Caddyfile 并重载 Caddy。

```caddyfile
game.example.com {
    reverse_proxy 127.0.0.1:4173 {
        flush_interval -1
    }
}
```

通过游戏域名进入大厅，邀请链接会使用同一域名。游戏通过 SSE 推送对局，使用 Nginx 时请在反向代理配置中设置 `proxy_buffering off;`。房间保存在内存中，每个站点运行一个游戏服务实例。

默认按 TCP 对端地址统计创建和加入房间的请求。部署反向代理时，可以用 `TRUSTED_PROXY_IPS` 列出游戏服务实际连接到的代理 IP，多个地址用逗号分隔。Caddy 和 Node 通过本机回环相连时可设 `TRUSTED_PROXY_IPS=127.0.0.1,::1`。Docker 部署时填写容器看到的代理地址。代理应根据实际对端设置或追加 `X-Forwarded-For`。服务从右向左经过已配置的代理，取第一个玩家地址计数。

## 更新现有站点

服务重启会清空房间，可以等玩家打完当前对局再更新。

1. 在 VPS 的仓库目录运行 `git pull --ff-only origin main`。
2. 直接运行 Node 时，重启现有游戏进程。Docker 部署时，运行 `docker build -t bubble-arcade .`，再用原来的端口映射、环境变量和重启策略重建容器。
3. 玩家刷新页面后重新建房。

## 局域网与房间

- **在家开服**　在 Mac App 或本地服务器的「局域网模式」中点「开房邀请好友」，真人和机器人合计 1–4 位都可以开局。朋友从局域网链接加入，房主电脑负责同步。使用 Node.js 手动开本地房可运行 `BUBBLE_LAN_HOST=1 node server.cjs`，再把终端列出的局域网地址发给好友。Mac App 会在常用端口 4173 被占用时自动选用其他端口。
- **本机邀请**　Mac App 的「邀请好友」会重新读取地址，优先推荐当前 Wi-Fi 的数字地址。还可选择「Mac 名称」，用同一房间的 `.local` 链接加入。本机浏览器的房间面板也会在打开时刷新数字地址，有多个入口时可以切换后复制。这些方式都需要两台设备能互相访问，访客 Wi-Fi 如果隔离设备，两种本地链接都可能打不开。
- **公网房间**　双人房里的两位真人，以及 2v2 中同队的 P1、P2 在对阵两个机器人时，会通过 WebRTC 尝试直连。大厅显示「设备直连已就绪」时，双方已建立通道。开局后以棋盘的线路提示为准。浏览器遇到临时连接故障时会自动重试，先通过服务器游戏也能在同一局切换。公网入口仍负责房间协商和后台进度同步。如果 Wi-Fi 限制设备互访且没有可用的直连路径，对局会使用房间服务器。三人和四人乱斗中，如果除房主外都是机器人，移动和放泡可由房主设备直接执行，服务器根据输入复算进度。三名及以上真人同场由服务器同步。整局都需保持与房间服务器的连接。
- **邀请链接**　经代理需要指定公网入口时可设 `PUBLIC_URL=https://game.example.com`。从本机回环地址建房且有多块网卡或使用 Docker 时，可设 `LAN_URL=http://房主局域网IP:4173`。Docker 用 `-e` 传入环境变量。好友也可以在同一大厅输入六位房间码。
- **多房间与重连**　每个服务实例最多保留 128 间房，各房间的对局互相独立。实际能同时流畅运行的房间数取决于服务器和网络。有人断线时对局会暂停，90 秒内连回原座位可以继续。客人离房或超时后，剩下的玩家回到房间大厅。房主离房或超时后房间关闭。

从源码构建离线 HTML 和多人联机包，运行 `python3 package_game.py`。用 `node --test tests/*.test.cjs` 运行规则和联机测试，用 `node --test tests/concurrent-rooms.cjs` 复测两个满员房。[四人对战延迟与同步测试](four-player-test.md)

### 房主能打开，好友看不到大厅

在 Mac 房主 App 里点「邀请好友 → 复制测试链接」，将链接发给另一台设备。浏览器房主可在房间面板展开「好友打不开邀请链接？」。测试页只需一次 HTTP 请求，保留当前地址、端口和房间码。

- **好友能看到「已连到游戏服务器」**　点「进入房间」。如果大厅提示房间已过期，让房主保持 App 开着，重新建房并发送新邀请。
- **只有房主能看到测试页**　让两台设备连接家庭主 Wi-Fi。Virgin Media Hub 的 Guest WiFi 可限制设备互访。若使用 VPN，请检查其局域网访问设置，再用好友设备的 Safari 或其他浏览器打开完整链接。[Virgin Media 访客网络说明](https://www.virginmedia.com/help/broadband/how-to-set-up-a-guest-network)
- **两台设备都在主 Wi-Fi**　若房主 Mac 已开启防火墙，在「System Settings → Network → Firewall → Options」检查入站设置。保持「Block all incoming connections」关闭，对 Bubble Arcade 或它随附的 `node` 监听程序选择「Allow incoming connections」。同一局域网的对局无需在路由器上做端口转发。[Apple 防火墙设置](https://support.apple.com/en-gb/guide/mac-help/mh11783/mac)

## 制作参考

双人房间参考了 SineYuan 的 BnBonline，开局倒计时和推箱参考了 tpoisonooo 的 BnB。地图、角色和像素素材由本项目独立制作。[BnBonline](https://github.com/SineYuan/BnBonline) · [BnB](https://github.com/tpoisonooo/BnB) · [实机视觉迭代](visual-review.md)
