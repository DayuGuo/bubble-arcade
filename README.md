# 泡泡大作战 · Bubble Arcade

两个人、两台浏览器，就能开一局像素水球对战。可以在八张原创地图里一对一交手，也可以联手挑战两名电脑对手。水球会连锁引爆，碰到被困的队友就能救人。每局限时两分钟。

## 在 VPS 上开服

在装有 Git 和 Docker 的服务器上执行以下命令。

```sh
git clone https://github.com/DayuGuo/bubble-arcade.git
cd bubble-arcade
docker build -t bubble-arcade .
docker run -d --name bubble-arcade --restart unless-stopped -p 4173:4173 bubble-arcade
```

在云防火墙和主机防火墙里允许 TCP 4173 入站，然后在浏览器打开 `http://服务器公网IP:4173/`。可以用手机流量打开这个地址，检查外网是否能进入大厅。查看服务日志可运行 `docker logs bubble-arcade`。

### 使用域名和 HTTPS

如果准备从同一台 VPS 上的 Caddy 转发流量，先把游戏子域名的 DNS 记录指向 VPS，开放 TCP 80 和 443。首次启动容器时，将上面的端口参数换成 `-p 127.0.0.1:4173:4173`。在 Caddyfile 中加入以下站点，将示例域名换成自己的域名，再重载 Caddy。

```caddyfile
game.example.com {
    reverse_proxy 127.0.0.1:4173 {
        flush_interval -1
    }
}
```

从 `https://game.example.com/` 进入大厅建房，邀请链接会使用同一域名。游戏通过 SSE 持续推送对局，使用 Nginx 时请在反向代理配置中设置 `proxy_buffering off;`。房间保存在内存中，部署时运行一个服务实例，重启服务后重新建房。

## 在自己的电脑上玩

已安装 Node.js 18 或更新版本时，在仓库根目录直接运行，无需安装 npm 依赖。

```sh
node server.cjs
```

浏览器打开 [本机游戏大厅](http://localhost:4173/)。在 macOS 上也可以双击 `启动双人联机.command`。同一 Wi-Fi 下，好友可以打开启动时终端列出的局域网地址；游戏期间保持房主的服务运行。端口占用时，macOS 或 Linux 可通过 `PORT=4180 node server.cjs` 更换端口。

**离线同屏**只需把 `泡泡大作战.html` 拖进浏览器。也可以下载联机压缩包，解压后按上面的步骤启动服务。从源码重新生成单文件和联机包的命令是 `python3 package_game.py`。[下载最新发行版](https://github.com/DayuGuo/bubble-arcade/releases/latest)

## 和好友开一局

1. 房主从两人都能访问的地址进入「好友联机」，选「双人对战」或「合作打电脑」，选好地图并创建房间。
2. 点击「复制邀请链接」发给好友。好友打开即加入，也可以在同一个大厅输入六位房间码。两人到齐后由房主开始对战。
3. 三秒倒计时后即可移动和放水球。顶住带 X 纹的木箱，持续往前走约 0.4 秒就能把它推向空位。水柱可以炸开木箱，石墙能挡住水柱。

| 玩法 | 移动 | 放水球 |
| --- | --- | --- |
| 单人或两台设备联机 | 方向键或 WASD | 空格 |
| 同屏双人的 1P | WASD | 空格 |
| 同屏双人的 2P | 方向键 | 回车 |

Esc 暂停或继续。触屏设备可以使用场地下方的方向键和水球按钮。

## 实现和参考

浏览器用 Canvas 绘制像素画面，Node.js 服务端统一计算移动、爆炸、救援和胜负，再把同一份对局快照发给两名玩家。运行 `node --test tests/*.test.cjs` 可检查开局倒计时和推箱规则。

双人房间设计参考了 SineYuan 的 BnBonline。开局倒计时和 X 纹推箱参考了 tpoisonooo 的 BnB。本项目独立制作了地图、角色和像素画。[BnBonline](https://github.com/SineYuan/BnBonline) · [BnB](https://github.com/tpoisonooo/BnB)

本项目采用 [MIT 许可证](LICENSE)。
