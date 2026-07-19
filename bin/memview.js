#!/usr/bin/env node
const { spawn } = require('child_process');
const { startServer } = require('../src/server');

const DEFAULT_PORT = 5321;

function openBrowser(url) {
  const platform = process.platform;
  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '""', url], { shell: false, detached: true, stdio: 'ignore' }).unref();
  } else if (platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

(async () => {
  const { port } = await startServer(DEFAULT_PORT);
  const url = `http://127.0.0.1:${port}`;
  console.log(`cc-memview running at ${url}`);
  console.log('Press Ctrl+C to stop.');
  openBrowser(url);
})();
