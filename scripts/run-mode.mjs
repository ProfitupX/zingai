import { spawn } from 'child_process';

const modeArg = process.argv[2] === 'local' ? 'local' : 'saas';
const cmdArg = process.argv[3] || 'dev';

const env = {
  ...process.env,
  VITE_APP_MODE: modeArg,
  CAPTIONGLOW_MODE: modeArg,
};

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
    '"npx vite --port 5173"',
    '"npx tsx watch server/index.ts"',
  ]);
  process.exit(code);
}
