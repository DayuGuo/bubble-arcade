# 部署网页版

游戏逻辑在玩家的浏览器里运行。部署只需要提供 HTML、JavaScript、WebP 图片、CSS 样式表和音乐文件。

## GitHub Pages 自动更新

推送到 `main` 后，[Browser game](https://github.com/DayuGuo/bubble-arcade/actions/workflows/web.yml) 会打包游戏并运行单元测试和浏览器测试。全部通过后，工作流只发布 `bubble-arcade-web.zip` 解压出的静态文件。拉取请求只运行测试。需要手动重发时，在工作流页面选择 **Run workflow** 和 `main`。

在仓库的 **Settings → Pages** 中选择 **GitHub Actions**，将自定义域名设为 `bubble-arcade.anotherdayu.com`。先在 GitHub 保存域名，再把 Cloudflare 中的 `bubble-arcade` 记录改为 CNAME，目标填 `dayuguo.github.io`，选择 **DNS only** 和自动 TTL。证书就绪后在 Pages 开启 **Enforce HTTPS**。后续更新无需修改 DNS。

如需回到上一版，可在 `main` 上撤销出问题的提交并重新推送。若要切回 VPS，先恢复原 DNS 记录并验证旧站可用，再解除 Pages 的域名绑定。

## 使用 VPS 自行部署

如果现有 VPS 使用本仓库的 Dockerfile，在仓库目录运行以下命令，然后用新镜像重新创建原来的容器，沿用原来的端口映射和反向代理设置。

```sh
git pull --ff-only
docker build -t bubble-arcade .
```

容器内仍监听 4173 端口。如果原来用 Node.js 直接运行，更新仓库后重启原来的 `node server.cjs` 进程即可。

## 静态托管

将最新版部署包完整解压到网站目录，保持 `index.html`、`assets/`、样式表和脚本的相对位置。网站会在 VPS 更新后提供新版游戏。[下载 bubble-arcade-web.zip](https://github.com/DayuGuo/bubble-arcade/releases/latest/download/bubble-arcade-web.zip)

也可以在仓库根目录运行 `python3 package_game.py`，自行生成同样布局的部署包。

静态包和 Node 服务都会给脚本、样式、图片和音乐的地址附上内容版本号。使用反向代理或 CDN 时，请让 `/` 和 `index.html` 每次重新验证，并让缓存区分不同的 `?v=` 参数。更新时整包替换，确保入口引用的文件都已上传。

网页版启动时加载春日庭院、通用素材和十张选图明信片。选定其他地图后，浏览器再下载对应的场景和角色素材。冒险中会提前下载下一关。如果过关时提示素材加载失败，恢复网络后点「重新载入」即可接着玩。

## 离线玩

用电脑浏览器打开下载的单文件即可开始游戏。图片、音效和背景音乐均已内嵌。[下载 bubble-arcade.html](https://github.com/DayuGuo/bubble-arcade/releases/latest/download/bubble-arcade.html)
