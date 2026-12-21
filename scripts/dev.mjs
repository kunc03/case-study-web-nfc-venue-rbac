import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const viteBin = isWin ? 'npx.cmd' : 'npx';

const serverProc = spawn(process.execPath, ['--experimental-strip-types', 'server/index.ts'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.PORT || '4300' },
});

const clientProc = spawn(viteBin, ['vite', '--port', '5176'], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown() {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
serverProc.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
clientProc.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
