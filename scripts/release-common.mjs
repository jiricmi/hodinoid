// Shared by release-android.mjs and release-publish.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..');
export const androidDir = join(root, 'android');
export const apk = join(androidDir, 'app/build/outputs/apk/release/app-release.apk');
export const keyFile = join(homedir(), '.config/hodinoid/release.jks');
const envFile = join(homedir(), '.config/hodinoid/signing.env');
export const buildTool = (name) => join(process.env.ANDROID_HOME, 'build-tools/37.0.0', name);

class Failure extends Error {}
export const fail = (message) => {
  throw new Failure(message);
};

export const step = (text) => console.log(`\n== ${text}`);

/** Runs with its output shown */
export const run = (command, args, options = {}) => {
  try {
    execFileSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  } catch {
    fail(`${command} ${args.join(' ')} failed`);
  }
};

/** Runs and returns what it printed */
export const read = (command, args, options = {}) =>
  execFileSync(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], ...options });

export const git = (...args) => read('git', args).toString().trim();

export function checkGit() {
  const branch = git('branch', '--show-current');
  if (branch !== 'main') fail(`Releases are built from main, this is ${branch || 'no branch'}`);
  if (git('status', '--porcelain')) fail('There are uncommitted changes');
}

/** The key's passwords and the SHA-256 of its certificate */
export function readKey() {
  for (const file of [keyFile, envFile]) {
    if (!existsSync(file)) fail(`No signing key: ${file} is missing, see README.md`);
    if (statSync(file).mode & 0o077) fail(`Others can read ${file}, run chmod 600 on it`);
  }
  // Not a shell file: everything after the first `=` is the value
  const values = Object.fromEntries(
    readFileSync(envFile, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z_]+)=(.*)$/)?.slice(1))
      .filter(Boolean),
  );
  const { KEY_ALIAS: alias, STORE_PASSWORD: password } = values;
  if (!alias || !password) fail(`KEY_ALIAS or STORE_PASSWORD is missing in ${envFile}`);
  try {
    const certificate = read(
      'keytool',
      ['-exportcert', '-keystore', keyFile, '-alias', alias, '-storepass:env', 'STORE_PASSWORD'],
      { env: { ...process.env, STORE_PASSWORD: password } },
    );
    return { alias, password, sha256: createHash('sha256').update(certificate).digest('hex') };
  } catch {
    return fail(`${keyFile} can't be opened with the alias and password in ${envFile}`);
  }
}

export function checkSignature(expected) {
  let output;
  try {
    output = read(buildTool('apksigner'), ['verify', '--print-certs', apk]).toString();
  } catch {
    fail('The APK has no valid signature');
  }
  const signers = [...output.matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)].map((m) => m[1]);
  if (signers.length === 0 || signers.some((signer) => signer !== expected)) {
    fail(`The APK is not signed with the release key, but with ${signers.join(', ') || 'none'}`);
  }
}

export function main(action) {
  try {
    if (!process.env.ANDROID_HOME) fail('Run it in the dev shell: nix develop');
    action();
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    console.error(`\nRelease failed: ${error.message}`);
    process.exitCode = 1;
  }
}
