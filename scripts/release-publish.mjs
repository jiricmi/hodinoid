// Uploads the APK made by `release:android` to a draft GitHub Release (ADR 0003). Builds nothing.
// `--dry-run` does all the checks and prints the notes, but creates no release.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apk, buildTool, checkGit, checkSignature, fail, git, main, read, readKey, root, run, step } from './release-common.mjs';

const dryRun = process.argv.includes('--dry-run');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const tag = `v${version}`;

const gh = (...args) => {
  try {
    return JSON.parse(read('gh', args).toString());
  } catch (error) {
    return fail(`gh ${args.join(' ')} failed: ${error.stderr ?? error.message}`);
  }
};

/** The commit to release: HEAD, the same as `main` on GitHub */
function checkPushed() {
  run('git', ['fetch', '--quiet', 'origin', 'main']);
  const head = git('rev-parse', 'HEAD');
  if (head !== git('rev-parse', 'FETCH_HEAD')) fail('main differs from main on GitHub, pull or push first');
  return head;
}

function checkUnreleased() {
  if (git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`)) {
    fail(`${tag} is already released, raise the version: npm version <version> --no-git-tag-version`);
  }
  const releases = gh('release', 'list', '--limit', '1000', '--json', 'tagName');
  if (releases.some(({ tagName }) => tagName === tag)) fail(`A draft of ${tag} already exists, publish or delete it`);
}

function checkCI(commit) {
  const { check_runs: runs } = gh('api', `repos/{owner}/{repo}/commits/${commit}/check-runs?per_page=100`);
  // `android` is skipped when no native files changed
  for (const [name, passed] of [['checks', ['success']], ['android', ['success', 'skipped']]]) {
    const [last] = runs
      .filter((run) => run.name === name && run.app.slug === 'github-actions')
      .sort((a, b) => b.id - a.id);
    if (!last) fail(`CI has no result of "${name}" for ${commit.slice(0, 7)} yet`);
    if (!passed.includes(last.conclusion)) fail(`CI: "${name}" is ${last.conclusion ?? last.status}, see ${last.html_url}`);
  }
}

/** The APK may be left from an older commit, or built for an emulator */
function checkApk(directory) {
  const badging = read(buildTool('aapt2'), ['dump', 'badging', apk]).toString();
  read('jar', ['xf', apk, 'assets/app.config'], { cwd: directory });
  const config = JSON.parse(readFileSync(join(directory, 'assets/app.config'), 'utf8'));
  const field = (pattern) => badging.match(pattern)?.[1];
  const facts = [
    ['app ID', field(/^package: name='([^']*)'/m), 'io.github.jiricmi.hodinoid'],
    ['version', field(/ versionName='([^']*)'/), version],
    ['version code', field(/ versionCode='([^']*)'/), git('rev-list', '--count', 'HEAD')],
    ['commit', config.extra?.commit, git('rev-parse', '--short=7', 'HEAD')],
    ['ABI', field(/^native-code: (.*)$/m), "'arm64-v8a'"],
  ];
  for (const [name, found, expected] of facts) {
    if (found !== expected) fail(`The APK has ${name} ${found}, not ${expected}; run release:android first`);
  }
}

function notes(commit, certificate) {
  const { body } = gh(
    'api', 'repos/{owner}/{repo}/releases/generate-notes', '-f', `tag_name=${tag}`, '-f', `target_commitish=${commit}`,
  );
  const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex');
  return `${body}

## Install

Needs a 64-bit ARM phone (\`arm64-v8a\`) with Android 7 or newer. Download \`hodinoid-${version}.apk\` below on the phone, open it and allow installing from that source. It installs over an older version, the data stays.

SHA-256 of the APK: \`${sha256}\`
SHA-256 of the signing certificate: \`${certificate}\`
`;
}

function publish() {
  step(`Checking git, CI and ${tag}`);
  checkGit();
  const commit = checkPushed();
  checkUnreleased();
  checkCI(commit);

  const directory = mkdtempSync(join(tmpdir(), 'hodinoid-'));
  try {
    step('Checking the APK');
    if (!existsSync(apk)) fail('There is no APK, run release:android first');
    const { sha256 } = readKey();
    checkSignature(sha256);
    checkApk(directory);

    const text = notes(commit, sha256);
    if (dryRun) {
      step('Dry run, nothing created. The notes would be:');
      console.log(text);
      return;
    }
    step(`Creating a draft of ${tag}`);
    const file = join(directory, `hodinoid-${version}.apk`);
    copyFileSync(apk, file);
    // The tag is created on this commit once the draft is published
    run('gh', [
      'release', 'create', tag, file, '--draft', '--target', commit, '--title', `Hodinoid ${version}`, '--notes', text,
    ]);
    console.log('Edit the notes and publish it on GitHub');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

main(publish);
