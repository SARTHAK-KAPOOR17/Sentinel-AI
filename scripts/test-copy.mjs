// Starts a separate copy of the app with Docker, with secrets and data of its own.
// Nothing of it remains after "remove".
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const secret = () => randomBytes(32).toString('hex');

const findFreePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

export async function prepareTestCopy(project, { settings, files = [] }) {
  const port = await findFreePort();
  const url = `http://localhost:${port}`;
  const env = {
    ...process.env,
    POSTGRES_PASSWORD: secret(),
    JWT_SECRET: secret(),
    APP_PORT: `127.0.0.1:${port}`,
    APP_URL: url,
    ...settings
  };

  function docker(args, input) {
    const { status, stdout, error } = spawnSync('docker', args, {
      cwd: ROOT,
      env,
      input,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'inherit']
    });
    if (error || status !== 0) throw error || new Error(`"docker ${args[0]}" failed. Is Docker running?`);
    return stdout;
  }

  const fileOptions = ['docker-compose.yml', ...files].flatMap((file) => ['--file', file]);
  const compose = (args, input) => docker(['compose', '--project-name', project, ...fileOptions, '--progress', 'quiet', ...args], input);
  const remove = () => compose(['down', '--volumes', '--rmi', 'local']);
  process.once('SIGINT', () => {
    remove();
    process.exit(130);
  });

  return {
    url,
    docker,
    compose,
    remove,
    start() {
      remove();
      compose(['up', '--build', '--detach', '--wait']);
    },
    // Runs a script with the code of the backend, and returns what it prints.
    runInBackend: (script, args = []) => compose(['exec', '-T', '--env', 'LOG_LEVEL=silent', 'backend', 'node', '--input-type=module', '-', ...args], script)
  };
}
