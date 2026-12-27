// Builds, signs and publishes the version in app/src-tauri/tauri.conf.json.
//   node tools/release.mjs notes.md             build only
//   node tools/release.mjs notes.md --publish   build, then create the GitHub release
// The signing key is ~/.tauri/lamma.key, or the path in LAMMA_KEY. It never belongs in this
// repository, and losing it means that installed copies can no longer update themselves.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'mfathy234/lamma';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = join(root, 'app');
const read = (...path) => readFileSync(join(...path), 'utf8');
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
const run = (command, args, options = {}) => execFileSync(command, args, { cwd: root, stdio: 'inherit', ...options });
const ask = (command, args) => execFileSync(command, args, { cwd: root, encoding: 'utf8' }).trim();

const [notesFile, flag] = process.argv.slice(2);
const publish = flag === '--publish';
if (!notesFile || !existsSync(notesFile)) stop('Give a file with the release notes.');
const notes = readFileSync(notesFile, 'utf8').trim();

const { version } = JSON.parse(read(app, 'src-tauri', 'tauri.conf.json'));
const others = {
  'package.json': JSON.parse(read(app, 'package.json')).version,
  'Cargo.toml': read(app, 'src-tauri', 'Cargo.toml').match(/^version = "(.+)"$/m)?.[1],
};
for (const [file, other] of Object.entries(others)) if (other !== version) stop(`${file} says ${other}, tauri.conf.json says ${version}.`);

const key = process.env.LAMMA_KEY ?? join(homedir(), '.tauri', 'lamma.key');
if (!existsSync(key)) stop(`No signing key at ${key}.`);
const { pubkey } = JSON.parse(read(app, 'src-tauri', 'tauri.conf.json')).plugins.updater;
if (!existsSync(`${key}.pub`) || readFileSync(`${key}.pub`, 'utf8').trim() !== pubkey) stop('This key does not belong to the one installed copies trust.');
if (publish) {
  if (ask('git', ['status', '--porcelain'])) stop('Commit your changes first.');
  if (ask('git', ['rev-parse', 'HEAD']) !== ask('git', ['ls-remote', 'origin', 'refs/heads/main']).split(/\s/)[0]) stop('Push to main first.');
}

run(process.execPath, [join(app, 'node_modules', '@tauri-apps', 'cli', 'tauri.js'), 'build', '--config', '{"bundle":{"createUpdaterArtifacts":true}}'], {
  cwd: app,
  env: {
    ...process.env,
    TAURI_SIGNING_PRIVATE_KEY: readFileSync(key, 'utf8').trim(),
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.LAMMA_KEY_PASSWORD ?? '',
    // Otherwise the program contains the folder names, and so the user name, of this computer.
    CARGO_ENCODED_RUSTFLAGS: `--remap-path-prefix=${homedir()}=home`,
  },
});

const bundle = join(app, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const name = `Lamma_${version}_x64-setup.exe`;
const setup = join(bundle, name);
const latest = join(bundle, 'latest.json');
writeFileSync(
  latest,
  JSON.stringify(
    {
      version,
      // Shown as plain text inside Lamma.
      notes: notes.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'),
      pub_date: new Date().toISOString(),
      platforms: {
        'windows-x86_64': {
          signature: read(bundle, `${name}.sig`).trim(),
          url: `https://github.com/${REPO}/releases/download/v${version}/${name}`,
        },
      },
    },
    null,
    2,
  ),
);
console.log(`${setup} (${(statSync(setup).size / 1024 / 1024).toFixed(1)} MB)\n${latest}`);
if (publish) run('gh', ['release', 'create', `v${version}`, setup, latest, '--repo', REPO, '--title', `Lamma ${version}`, '--notes-file', resolve(notesFile), '--target', 'main']);
