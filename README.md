# 泡泡大作战 · Bubble Arcade

在像素庭院里放水泡，炸开木箱，躲过连锁水柱。自己练习、和好友组队打电脑，或约两三位朋友一起乱斗。

**[在线试玩](https://bubble-arcade.anotherdayu.com/)** · **[下载 macOS 安装包](https://github.com/DayuGuo/bubble-arcade/releases/latest/download/Bubble-Arcade-macOS.dmg)** · [下载离线版](https://github.com/DayuGuo/bubble-arcade/releases/latest/download/bubble-arcade.html)

![本地双人组队战，十字水柱下方的草地上可以捡到珊瑚橙底跑鞋和石板灰底盾牌](docs/desktop-match.webp)

<details>
<summary>查看手机版 2v2 实机画面</summary>

<img src="docs/mobile-team.webp" width="320" alt="手机竖屏 2v2 对战，棋盘上有跑鞋和盾牌，场下四人的道具栏显示 P4 已捡到一双跑鞋">

</details>

[查看首次加载画面](docs/first-load.webp)

## 怎么玩

- **联机对战**　建房后把邀请链接或六位房间码发给好友。「混战」可选 2、3 或 4 人，各自为战。也可以用机器人补齐所选人数。
- **两人组队**　选「组队 2v2」。房主和第一位加入的好友默认同队，直接开始就是两人对两个机器人。等另外两位好友入座再开始，就是四位真人分队对战。每局开始时空位自动由机器人补齐。
- **局域网模式**　自己玩时，选「混战」和 0–3 名机器人，点「自己开始」。0 名就是不限时练习。要邀请好友，在 Mac 房主 App 或本地服务器点「开房邀请好友」，把链接发给同一 Wi-Fi 的好友。混战只需 1–4 位就能开始，局域网也支持 2v2。单文件 HTML 支持离线练习和打机器人。
- **本地双人**　电脑浏览器首页选「本地双人」，可以互相对战，也可以组队打两个机器人。P1 用 WASD 移动，P2 用方向键移动。放泡键默认是 P1 的 F 和 P2 的 M。在齿轮「游戏设置 → 本地双人放泡键」点选玩家，再按新键，浏览器会记住。被困并持有自救针时也用自己的放泡键脱身。
- **换地图**　在大厅点棋盘旁的「切换地图」，从九张预览图中选择。联机房间由房主在开局前切换，其他玩家会同步看到新地图。
- **操作**　方向键或 WASD 移动，空格放水泡。手机和平板用左侧十字键滑指换向，松手或滑回中央就停下。右手可以同时点按放泡。

水柱会炸开木箱，也会引爆其他水泡。被水柱击中后会困在原地，可以按放泡键用自救针脱身，组队时也可以让队友碰你救援。对战限时两分钟，满一分钟开始空投，之后每十秒再投一批。金框道具可以捡，落下的蓝色水泡会爆开。

## 五种道具

| 道具 | 捡起来有什么用 |
| --- | --- |
| <img src="docs/item-capacity.png" width="32" height="32" alt=""> 水泡 +1 | 同时可放的水泡多 1 个，最多 5 个。 |
| <img src="docs/item-power.png" width="32" height="32" alt=""> 炸弹 | 水柱向上、下、左、右各多延伸 1 格，每个方向最多 8 格。 |
| <img src="docs/item-speed.png" width="32" height="32" alt=""> 跑鞋 | 本局移动速度变快，可以重复拾取。 |
| <img src="docs/item-shield.png" width="32" height="32" alt=""> 盾牌 | 保护你 6 秒，期间碰到水柱也不会被困。再捡一面会重新计时。 |
| <img src="docs/item-needle.png" width="32" height="32" alt=""> 自救针（粉色底） | 每捡一枚就存一枚。被水泡困住时，按自己的放泡键或点放泡按钮，消耗一枚即可脱身。 |

场边的道具栏显示每位角色各捡了多少件。点头像或道具栏，可以查看当前能力、护盾剩余时间和还能用几枚自救针。

## 在 Mac 上开房

1. 下载 macOS 安装包，打开 DMG，把游戏拖进「应用程序」后双击打开。应用自带游戏、音乐和房间服务器。
2. 在「局域网模式」点「开房邀请好友」，再点 Mac 窗口的「邀请好友」，把推荐链接发给同一 Wi-Fi 下的朋友。对方用 Safari 等浏览器打开即可，也可以扫码。如果数字地址打不开，在邀请窗口选择「Mac 名称」，把这个备用链接发给对方。
3. 好友入座后就能开局，空位也可以添加机器人。房主看到「本机房间服务器」、好友看到「局域网服务器」时，对战数据只在你们的网络里传输。对局期间让 Mac 保持唤醒。

支持 Apple 芯片与 Intel Mac，系统要求 macOS 13.5 或更高。首次打开若被 macOS 拦截，在「系统设置 → 隐私与安全性」为本应用选择「仍要打开」。系统询问本地网络或入站连接权限时，选择「允许」即可局域网联机。

## 用 Node.js 开房

电脑安装 Node.js 18 或更新版本，在仓库目录运行 `BUBBLE_LAN_HOST=1 node server.cjs`，打开 [本机大厅](http://localhost:4173/)。同一 Wi-Fi 下的好友用终端显示的局域网地址加入。macOS 也可以双击 `启动双人联机.command` 开服。

<a name="更新现有站点"></a>

[在 VPS 上部署](docs/deployment.md) · [更新现有站点](docs/deployment.md#更新现有站点) · [下载多人联机包](https://github.com/DayuGuo/bubble-arcade/releases/latest)

游戏代码采用 [MIT 许可证](LICENSE)。配乐由 Juhani Junkala 以 CC0 发布。[音乐来源](assets/music/CREDITS.md)
