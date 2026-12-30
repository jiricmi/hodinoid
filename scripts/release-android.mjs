// Checks, builds, signs and installs the release app over ADB (ADR 0003). Never uninstalls.
import { androidDir, apk, checkGit, checkSignature, fail, keyFile, main, read, readKey, run, step } from './release-common.mjs';

// Another ABI is only for trying the command out on an emulator
const abi = process.env.RELEASE_ABI ?? 'arm64-v8a';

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

function release() {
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

main(release);
