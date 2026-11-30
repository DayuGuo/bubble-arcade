#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 18 ? 1 : 0)'; then
  printf '%s\n' '请先安装 Node.js 18 或更新版本，再双击本文件。' 'https://nodejs.org/zh-cn/download'
  exit 1
fi

printf '%s\n' '正在启动泡泡大作战。保留此窗口即可联机，按 Control+C 结束服务。'
export BUBBLE_LAN_HOST=1
if [[ "$(uname -s)" != Darwin ]]; then
  exec node server.cjs
fi
exec node - <<'NODE'
const { fork, execFile } = require('node:child_process');
const server = fork('./server.cjs', [], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    if (server.exitCode === null && !server.killed) server.kill(signal);
  });
}

server.once('message', message => {
  if (message?.type !== 'listening' || !Number.isInteger(message.port)) return;
  const url = 'http://127.0.0.1:' + message.port + '/';
  execFile('/usr/bin/open', [url], err => {
    if (err) console.error('请在浏览器打开 ' + url);
  });
});

server.once('error', err => {
  console.error('启动失败：' + err.message);
  process.exitCode = 1;
});
server.once('exit', (code, signal) => {
  process.exitCode = code ?? (signal === 'SIGINT' ? 0 : 1);
});
NODE
