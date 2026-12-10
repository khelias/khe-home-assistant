// `npm run build`: writes house3d/ (what the deploy copies to HA's www/house3d/ and the demo
// serves) and demo/model.json, all committed, with house3d/build.json recording what they were
// built from (docs/decisions/021). `node card/build.mjs --check` fails when the sources or the
// engine in the lock file have changed since, or when a built file has: the deploy copies what is
// committed, so this is its integrity check, run by scripts/check.sh and CI.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'house3d');
const MANIFEST = join(OUT, 'build.json');
const DEMO_MODEL = 'demo/model.json';
// the packages whose code is in the bundle; a toolchain bump is not an input, so its PR passes
const PACKAGES = ['@khelias/house3d', 'three'];

const sha = (data) => createHash('sha256').update(data).digest('hex');
const at = (path) => relative(ROOT, path).split(sep).join('/');
// a text file is hashed with LF line ends: Git for Windows checks it out with CRLF
const digest = (f) => {
  const data = readFileSync(f);
  return sha(/\.(ts|mjs|js|json|md)$/.test(f) ? data.toString('utf-8').replaceAll('\r\n', '\n') : data);
};
const files = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name === '.DS_Store' ? [] : [join(dir, e.name)]))
  .sort();

const locked = (name) => {
  const entry = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf-8')).packages[`node_modules/${name}`];
  if (!entry) throw new Error(`package-lock.json has no ${name}`);
  return { version: entry.version, integrity: entry.integrity };
};

function inputs() {
  const sources = [...files(join(ROOT, 'card', 'src')), join(ROOT, 'card', 'build.mjs'), join(ROOT, 'vite.config.ts'), join(ROOT, 'tsconfig.json')];
  return {
    sources: Object.fromEntries(sources.map((f) => [at(f), digest(f)])),
    packages: Object.fromEntries(PACKAGES.map((name) => [name, locked(name)])),
  };
}
// the bundler's versions name the build too: a rebuild after its bump changes the files, so ?v=
// has to change with them
const tools = () => Object.fromEntries(['vite', 'rolldown'].map((name) => [name, locked(name).version]));
const versionOf = (i, t) => sha(JSON.stringify([i, t])).slice(0, 10);

const outputs = () => Object.fromEntries([...files(OUT).filter((f) => f !== MANIFEST), join(ROOT, DEMO_MODEL)]
  .map((f) => [at(f), digest(f)]));

function differences(want, have, what) {
  return [...new Set([...Object.keys(want), ...Object.keys(have)])].sort()
    .filter((k) => JSON.stringify(want[k]) !== JSON.stringify(have[k]))
    .map((k) => `${what} ${k}: ${!(k in want) ? 'not in build.json' : !(k in have) ? 'missing' : 'changed'}`);
}

function check() {
  if (!existsSync(MANIFEST)) return ['house3d/build.json is missing'];
  const built = JSON.parse(readFileSync(MANIFEST, 'utf-8'));
  const now = inputs();
  const out = [
    ...differences(built.inputs?.sources ?? {}, now.sources, 'source'),
    ...differences(built.inputs?.packages ?? {}, now.packages, 'package'),
    ...differences(built.outputs ?? {}, outputs(), 'built file'),
  ];
  if (!out.length && built.version !== versionOf(now, built.tools)) out.push('build.json: its version is not its inputs\'');
  return out;
}

async function write() {
  const { build } = await import('vite');
  const now = inputs(), used = tools();
  const version = versionOf(now, used);
  rmSync(OUT, { recursive: true, force: true });
  process.env.HOUSE3D_VERSION = version;
  for (const mode of ['engine', 'card']) await build({ configFile: join(ROOT, 'vite.config.ts'), root: ROOT, mode, logLevel: 'warn' });
  const cli = join(ROOT, 'node_modules/@khelias/house3d/dist/cli.js');
  execFileSync(process.execPath, [cli, 'assets', join(OUT, 'assets')], { stdio: 'inherit' });
  writeFileSync(join(ROOT, DEMO_MODEL), execFileSync(process.execPath, [cli, 'model', '--demo']));
  writeFileSync(MANIFEST, `${JSON.stringify({ version, inputs: now, tools: used, outputs: outputs() }, null, 1)}\n`);
  console.log(`built house3d/ ${version} (@khelias/house3d ${now.packages['@khelias/house3d'].version})`);
}

if (process.argv.includes('--check')) {
  const problems = check();
  if (problems.length) {
    console.error(`house3d build.json does not match (run \`npm run build\` and commit the result):\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
} else await write();
