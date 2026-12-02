# 部署网页版

游戏逻辑在玩家的浏览器里运行。部署只需要提供 HTML、JavaScript、像素图和音乐文件。

## 更新现有站点

如果现有 VPS 使用本仓库的 Dockerfile，在仓库目录运行以下命令，然后用新镜像重新创建原来的容器，沿用原来的端口映射和反向代理设置。

```sh
git pull --ff-only
docker build -t bubble-arcade .
```

容器内仍监听 4173 端口。如果原来用 Node.js 直接运行，更新仓库后重启原来的 `node server.cjs` 进程即可。

## 静态托管

从 [GitHub Releases](https://github.com/DayuGuo/bubble-arcade/releases/latest) 下载 `bubble-arcade-web.zip`，解压到网站目录，让 `index.html` 和 `assets/` 位于同一级。也可以运行 `python3 package_game.py` 自行生成发布包。

## 离线玩

下载同一发布页中的 `bubble-arcade.html`，在电脑上用浏览器打开即可。单文件包含图片、音效所需代码和背景音乐。
