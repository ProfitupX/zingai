import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const modeArg = process.argv[2] === 'local' ? 'local' : 'saas';
const cmdArg = process.argv[3] || 'dev';

function getLanIpv4Addresses() {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const fam = typeof net.family === 'string' ? net.family : String(net.family);
      if ((fam === 'IPv4' || fam === '4') && !net.internal) {
        ips.push({ iface: name, address: net.address });
      }
    }
  }
  return ips;
}

function getFreeBytes(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const stat = fs.statfsSync(dirPath);
    return Number(stat.bavail) * Number(stat.bsize);
  } catch {
    return 0;
  }
}

function cleanStaleRemotionDirs(dirPath, maxAgeMs = 15 * 60 * 1000) {
  try {
    if (!fs.existsSync(dirPath)) return;
    const now = Date.now();
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (!/^remotion-(webpack-bundle-|v4\.)/i.test(entry.name)) continue;
      const fullPath = path.join(dirPath, entry.name);
      try {
        const st = fs.statSync(fullPath);
        if (now - st.mtimeMs >= maxAgeMs) {
          fs.rmSync(fullPath, { recursive: true, force: true });
        }
      } catch {
        // Ignore locked active temp folders
      }
    }
  } catch {
    // Ignore permission errors
  }
}

function buildRuntimeEnv() {
  const nextEnv = {
    ...process.env,
    VITE_APP_MODE: modeArg,
    CAPTIONGLOW_MODE: modeArg,
  };

  if (cmdArg === 'build') {
    return nextEnv;
  }

  const sysTmp = os.tmpdir();
  const workspaceTmp = path.resolve(process.cwd(), '.remotion-tmp');
  cleanStaleRemotionDirs(sysTmp, 5 * 60 * 1000);
  cleanStaleRemotionDirs(workspaceTmp, 5 * 60 * 1000);

  const sysFree = getFreeBytes(sysTmp);
  const workspaceFree = getFreeBytes(workspaceTmp);
  const FIVE_GB = 5 * 1024 * 1024 * 1024;

  if (sysFree < FIVE_GB && workspaceFree > sysFree) {
    fs.mkdirSync(workspaceTmp, { recursive: true });
    nextEnv.TEMP = workspaceTmp;
    nextEnv.TMP = workspaceTmp;
    nextEnv.TMPDIR = workspaceTmp;
    console.log(
      `[ZingAI] Redirected Remotion temp dir to ${workspaceTmp} (${(workspaceFree / 1024 ** 3).toFixed(1)} GB free; system temp had ${(sysFree / 1024 ** 3).toFixed(2)} GB)`
    );
  }

  return nextEnv;
}

const env = buildRuntimeEnv();

if (cmdArg !== 'build') {
  const lanIps = getLanIpv4Addresses();
  const port = cmdArg === 'start' ? Number(process.env.PORT || 3001) : 5173;
  if (lanIps.length > 0) {
    console.log('');
    console.log('📱 Mobile / Shared Wi-Fi LAN URLs:');
    for (const item of lanIps) {
      console.log(`   -> http://${item.address}:${port}  (${item.iface})`);
    }
    console.log('');
  }
}

const run = (command, args) =>
  new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: true,
      env,
    });
    child.on('exit', (code) => resolve(code ?? 0));
  });

if (cmdArg === 'build') {
  const code = await run('npx', ['vite', 'build']);
  process.exit(code);
} else if (cmdArg === 'start') {
  env.NODE_ENV = 'production';
  const code = await run('npx', ['tsx', 'server/index.ts']);
  process.exit(code);
} else {
  const code = await run('npx', [
    'concurrently',
    '-n',
    'UI,API',
    '-c',
    'cyan,magenta',
    '"npx vite --host 0.0.0.0 --port 5173"',
    '"npx tsx watch --exclude .remotion-tmp --exclude renders --exclude uploads --exclude dist --exclude public server/index.ts"',
  ]);
  process.exit(code);
}
