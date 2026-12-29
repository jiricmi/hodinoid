// Checks, builds, signs and installs the release app over ADB (ADR 0003). Never uninstalls.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const androidDir = join(root, 'android');
const apk = join(androidDir, 'app/build/outputs/apk/release/app-release.apk');
const keyFile = join(homedir(), '.config/hodinoid/release.jks');
const envFile = join(homedir(), '.config/hodinoid/signing.env');
// Another ABI is only for trying the command out on an emulator
const abi = process.env.RELEASE_ABI ?? 'arm64-v8a';

class Failure extends Error {}
const fail = (message) => {
  throw new Failure(message);
};

const step = (text) => console.log(`\n== ${text}`);

/** Runs with its output shown */
const run = (command, args, options = {}) => {
  try {
    execFileSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  } catch {
    fail(`${command} ${args.join(' ')} failed`);
  }
};

/** Runs and returns what it printed */
const read = (command, args, options = {}) =>
  execFileSync(command, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], ...options });

const git = (...args) => read('git', args).toString().trim();

function checkGit() {
  const branch = git('branch', '--show-current');
  if (branch !== 'main') fail(`Releases are built from main, this is ${branch || 'no branch'}`);
  if (git('status', '--porcelain')) fail('There are uncommitted changes');
}

/** The key's passwords and the SHA-256 of its certificate */
function readKey() {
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

/** The serial number of the one phone to install on */
function findPhone() {
  const devices = read('adb', ['devices'])
    .toString()
    .split('\n')
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter(([serial, state]) => serial && state);
  const wanted = process.env.ANDROID_SERIAL;
  const found = wanted ? devices.filter(([serial]) => serial === wanted) : devices;
  if (found.length === 0) fail(wanted ? `Phone ${wanted} is not connected` : 'No phone is connected');
  if (found.length > 1) {
    const serials = found.map(([serial]) => serial).join(', ');
    fail(`Several devices are connected, pick one with ANDROID_SERIAL: ${serials}`);
  }
  const [serial, state] = found[0];
  if (state !== 'device') fail(`Phone ${serial} is ${state}, allow USB debugging on it`);
  return serial;
}

function checkSignature(expected) {
  const buildTools = join(process.env.ANDROID_HOME, 'build-tools/37.0.0');
  let output;
  try {
    output = read(join(buildTools, 'apksigner'), ['verify', '--print-certs', apk]).toString();
  } catch {
    fail('The APK has no valid signature');
  }
  const signers = [...output.matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)].map((m) => m[1]);
  if (signers.length === 0 || signers.some((signer) => signer !== expected)) {
    fail(`The APK is not signed with the release key, but with ${signers.join(', ') || 'none'}`);
  }
}

function release() {
  if (!process.env.ANDROID_HOME) fail('Run it in the dev shell: nix develop');

  step('Checking git, the signing key and the phone');
  checkGit();
  const key = readKey();
  const phone = findPhone();

  step('Tests and type check');
  run('npm', ['test']);
  run('npm', ['run', 'typecheck']);

  step(`Building (${abi})`);
  const env = { ...process.env, APP_VARIANT: 'release', NODE_ENV: 'production' };
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], { env });
  const signing = 'ORG_GRADLE_PROJECT_android.injected.signing';
  run('./gradlew', ['assembleRelease', `-PreactNativeArchitectures=${abi}`], {
    cwd: androidDir,
    env: {
      ...env,
      [`${signing}.store.file`]: keyFile,
      [`${signing}.store.password`]: key.password,
      [`${signing}.key.alias`]: key.alias,
      [`${signing}.key.password`]: key.password,
    },
  });

  step('Checking the signature of the APK');
  checkSignature(key.sha256);

  step(`Installing on ${phone}`);
  try {
    run('adb', ['-s', phone, 'install', '-r', apk]);
  } catch {
    fail('Not installed, the app on the phone and its data were left as they were');
  }
}

try {
  release();
} catch (error) {
  if (!(error instanceof Failure)) throw error;
  console.error(`\nRelease failed: ${error.message}`);
  process.exitCode = 1;
}
