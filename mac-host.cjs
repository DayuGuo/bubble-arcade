'use strict';

// The native app owns this process and keeps its stdin pipe open. Launching
// a separate app instance must never attach it to an unrelated HTTP server.
const readline = require('node:readline');
process.env.HOST = '0.0.0.0';
process.env.BUBBLE_LAN_HOST = '1';
for (const key of ['LAN_URL', 'PUBLIC_URL', 'TRUSTED_PROXY_IPS']) delete process.env[key];
const {server, lanOrigins} = require('./server.cjs');

function report() {
  if (server.listening) process.stdout.write(JSON.stringify({
    type:'listening', port:server.address().port, origins:lanOrigins(),
  }) + '\n');
}
const input = readline.createInterface({input:process.stdin, terminal:false});
input.on('line', line => {
  const [command, wifi, primary] = line.split('\t');
  if (command !== 'origins') return;
  if (wifi !== undefined) process.env.BUBBLE_WIFI_INTERFACES = wifi;
  if (primary !== undefined) process.env.BUBBLE_PRIMARY_IPV4 = primary;
  report();
});
input.on('close', () => process.exit(0));
server.once('error', error => {
  if (error.code !== 'EADDRINUSE') throw error;
  server.listen(0, process.env.HOST);
});
server.once('listening', report);
server.listen(4173, process.env.HOST);
