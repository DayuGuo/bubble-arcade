# 泡泡大作战 · Bubble Arcade

在像素庭院里放水泡，炸开木箱，躲过连锁水柱。你可以独自练习，和好友组队打电脑，或在四人房里各自为战。

**[在线试玩](https://bubble-arcade.anotherdayu.com/)** · **[下载 macOS 安装包](https://github.com/DayuGuo/bubble-arcade/releases/latest/download/Bubble-Arcade-macOS.dmg)** · [下载离线版](https://github.com/DayuGuo/bubble-arcade/releases/latest/download/bubble-arcade.html)

![春日庭院的实机画面，场边道具栏记录每位角色的拾取次数](docs/item-pickups.webp)

## 怎么玩

- **自己玩**　点「单人练习」可以不限时熟悉操作。想打对战，创建四人房，在三个空位各加一个电脑。开局显示「本机对战 · 三名电脑」时，移动和放泡都在你的设备上响应。
- **和好友玩**　创建双人房或四人房，分享邀请链接。空位可以添加机器人，坐满后由房主开始对战。
- **同一 Wi-Fi 的两人**　也可以在公网大厅创建双人房。两位真人到齐后，大厅显示「设备直连已就绪」就可以开始。开局后看棋盘上的线路提示，「设备直连」表示移动和放泡直接在两台设备之间传输，「房间服务器」表示当前由服务器同步。
- **操作**　方向键或 WASD 移动，空格放水泡。手机用屏幕上的方向键和放泡按钮。同屏双人时，1P 用 WASD 和空格，2P 用方向键和回车。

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
2. 在大厅创建双人房或四人房，点「邀请好友」，把推荐链接发给同一 Wi-Fi 下的朋友。对方用 Safari 等浏览器打开即可，也可以扫码。如果数字地址打不开，在邀请窗口选择「Mac 名称」，把这个备用链接发给对方。
3. 好友入座后就能开局，空位也可以添加机器人。房主看到「本机房间服务器」、好友看到「局域网服务器」时，对战数据只在你们的网络里传输。对局期间让 Mac 保持唤醒。

支持 Apple 芯片与 Intel Mac，系统要求 macOS 13.5 或更高。首次打开若被 macOS 拦截，在「系统设置 → 隐私与安全性」为本应用选择「仍要打开」。系统询问本地网络或入站连接权限时，选择「允许」即可局域网联机。

## 用 Node.js 开房

电脑安装 Node.js 18 或更新版本，在仓库目录运行 `node server.cjs`，打开 [本机大厅](http://localhost:4173/)。同一 Wi-Fi 下的好友用终端显示的局域网地址加入。macOS 也可以双击 `启动双人联机.command` 开服。

<a name="更新现有站点"></a>

[在 VPS 上部署](docs/deployment.md) · [更新现有站点](docs/deployment.md#更新现有站点) · [下载多人联机包](https://github.com/DayuGuo/bubble-arcade/releases/latest)

游戏代码采用 [MIT 许可证](LICENSE)。配乐由 Juhani Junkala 以 CC0 发布。[音乐来源](assets/music/CREDITS.md)
