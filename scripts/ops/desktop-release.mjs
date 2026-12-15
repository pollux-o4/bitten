import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const signingEnv = 'TAURI_SIGNING_PRIVATE_KEY_PATH';
const passwordEnv = 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD';

function tauri(args, options = {}) {
  execFileSync('pnpm', ['--filter', '@bitten/desktop', 'exec', 'tauri', ...args], {
    cwd: root,
    ...options,
  });
}

function releaseBase() {
  const url = new URL(process.env.BITTEN_UPDATE_URL ?? '');
  const match = /^\/([\w.-]+)\/([\w.-]+)\/releases\/latest\/download\/latest\.json$/.exec(url.pathname);
  if (
    url.protocol !== 'https:' ||
    url.host !== 'github.com' ||
    !match ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error('BITTEN_UPDATE_URL에 GitHub Releases의 latest.json 주소를 설정하세요.');
  return new URL('../../', url).href;
}

function versionOf(value) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value ?? '') || value === '0.0.0')
    throw new Error('0.0.0보다 큰 정식 버전을 지정하세요.');
  return value;
}

function generate(path) {
  const key = resolve(path ?? join(homedir(), '.tauri', 'bitten.key'));
  if (existsSync(key) || existsSync(`${key}.pub`)) throw new Error('이미 키 파일이 있습니다.');
  process.umask(0o077);
  mkdirSync(dirname(key), { recursive: true });
  // Tauri 생성 출력에 개인키가 포함될 수 있어 성공 시에도 출력하지 않는다.
  const env = { ...process.env };
  delete env.CI;
  tauri(['signer', 'generate', '-w', key], { env, stdio: ['inherit', 'pipe', 'inherit'] });
  process.stdout.write('서명 키 생성 완료. .pub 파일의 내용을 BITTEN_UPDATE_PUBKEY에 설정하세요.\n');
}

function build() {
  const config = JSON.parse(readFileSync(join(root, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'));
  const version = versionOf(config.version);
  const cargo = readFileSync(join(root, 'apps/desktop/src-tauri/Cargo.toml'), 'utf8');
  if (cargo.match(/^version = "([^"]+)"/m)?.[1] !== version) throw new Error('Tauri와 Cargo 버전을 일치시키세요.');
  releaseBase();
  if (!process.env.BITTEN_UPDATE_PUBKEY?.trim()) throw new Error('BITTEN_UPDATE_PUBKEY를 설정하세요.');
  tauri(['build', '--bundles', 'appimage', '--config', '{"bundle":{"active":true}}'], { stdio: 'inherit' });
}

function prepare(version, input, output) {
  versionOf(version);
  if (!input || !output || !/^[\w.-]+\.AppImage$/.test(basename(input)))
    throw new Error('prepare <버전> <AppImage 파일> <새 출력 디렉터리>');
  const filename = basename(input);
  const url = `${releaseBase()}download/v${version}/${encodeURIComponent(filename)}`;
  const key = process.env[signingEnv];
  if (!key || !process.env[passwordEnv]) throw new Error('서명 키 경로와 암호를 설정하세요.');
  const publicKey = readFileSync(`${resolve(key)}.pub`, 'utf8').trim();
  if (!publicKey || publicKey !== process.env.BITTEN_UPDATE_PUBKEY?.trim())
    throw new Error('키의 .pub 파일과 BITTEN_UPDATE_PUBKEY가 다릅니다.');
  mkdirSync(output);
  const artifact = resolve(output, filename);
  copyFileSync(input, artifact, constants.COPYFILE_EXCL);
  const env = { ...process.env, [signingEnv]: resolve(key) };
  delete env.TAURI_SIGNING_PRIVATE_KEY;
  tauri(['signer', 'sign', '--app-version', version, artifact], {
    env,
    stdio: 'pipe',
  });
  const signature = readFileSync(`${artifact}.sig`, 'utf8').trim();
  if (!signature) throw new Error('서명 파일이 비어 있습니다.');
  writeFileSync(join(output, 'latest.json'), `${JSON.stringify({ version, url, signature }, null, 2)}\n`, {
    flag: 'wx',
  });
  process.stdout.write('서명된 AppImage와 latest.json 준비 완료.\n');
}

function publish(output) {
  const manifestPath = resolve(output, 'latest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const version = versionOf(manifest.version);
  const base = releaseBase();
  const tag = `v${version}`;
  const filename = basename(new URL(manifest.url).pathname);
  if (!/^[\w.-]+\.AppImage$/.test(filename) || manifest.url !== `${base}download/${tag}/${filename}`)
    throw new Error('배포 매니페스트의 파일 주소와 BITTEN_UPDATE_URL이 일치하지 않습니다.');
  const artifact = resolve(output, filename);
  const signature = readFileSync(`${artifact}.sig`, 'utf8').trim();
  if (!signature || manifest.signature !== signature) throw new Error('매니페스트와 서명 파일이 다릅니다.');
  const repo = new URL(base).pathname.split('/').slice(1, 3).join('/');
  execFileSync(
    'gh',
    ['release', 'create', tag, artifact, manifestPath, '--repo', repo, '--verify-tag', '--generate-notes'],
    {
      stdio: 'inherit',
    },
  );
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === 'key' && args.length <= 1) generate(...args);
  else if (command === 'build' && args.length === 0) build();
  else if (command === 'prepare' && args.length === 3) prepare(...args);
  else if (command === 'publish' && args.length === 1) publish(...args);
  else
    throw new Error(
      '사용법: key [키 경로] | build | prepare <버전> <AppImage> <새 출력 디렉터리> | publish <출력 디렉터리>',
    );
} catch (error) {
  // 자식 프로세스의 출력·인수와 파일시스템 오류에 담긴 로컬 경로는 표시하지 않는다.
  console.error(error.code || error.cmd ? '작업 실패. 입력 파일, 서명 설정 및 도구를 확인하세요.' : error.message);
  process.exitCode = 1;
}
