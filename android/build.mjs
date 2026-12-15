// Builds the Android widget app: `npm run android:build` from the repo root.
//
// 1. Finds Java (Android Studio's bundled one) and the Android SDK.
// 2. The first time, makes your private signing key in android/keystore/ (never committed).
//    Keep that folder: Android only installs updates signed with the same key.
// 3. Runs the unit tests and builds android/dist/MailMind-widget.apk.

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const win = process.platform === 'win32';

function firstExisting(paths) {
  return paths.filter(Boolean).find((p) => existsSync(p));
}

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const javaHome = firstExisting([
  process.env.JAVA_HOME && existsSync(join(process.env.JAVA_HOME, 'bin', win ? 'java.exe' : 'java')) ? process.env.JAVA_HOME : null,
  win && 'C:\\Program Files\\Android\\Android Studio\\jbr',
  process.platform === 'darwin' && '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  '/opt/android-studio/jbr',
]);
if (!javaHome) fail('Java not found. Install Android Studio (free), or set JAVA_HOME to a JDK 17 or newer.');

const sdk = firstExisting([
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  win && process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
  process.env.HOME && join(process.env.HOME, 'Library', 'Android', 'sdk'),
  process.env.HOME && join(process.env.HOME, 'Android', 'Sdk'),
]);
if (!sdk) fail('Android SDK not found. Open Android Studio once so it downloads the SDK, or set ANDROID_HOME.');

const env = { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: sdk };

// local.properties tells Gradle where the SDK is (machine-specific, not committed).
writeFileSync(join(root, 'local.properties'), `sdk.dir=${sdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:')}\n`);

// Private signing key, made once.
const keyDir = join(root, 'keystore');
const keyFile = join(keyDir, 'mailmind-release.jks');
const propsFile = join(root, 'keystore.properties');
if (!existsSync(keyFile) || !existsSync(propsFile)) {
  if (existsSync(keyFile) !== existsSync(propsFile)) {
    fail('android/keystore/ and android/keystore.properties must both exist (or neither). Restore the missing one from your backup.');
  }
  mkdirSync(keyDir, { recursive: true });
  const password = randomBytes(24).toString('base64url');
  console.log('Making your private signing key (first build only)…');
  execFileSync(join(javaHome, 'bin', win ? 'keytool.exe' : 'keytool'), [
    '-genkeypair', '-keystore', keyFile, '-storetype', 'PKCS12', '-alias', 'mailmind',
    '-keyalg', 'RSA', '-keysize', '3072', '-validity', '36500',
    '-storepass', password, '-keypass', password, '-dname', 'CN=MailMind',
  ], { stdio: 'inherit', env });
  writeFileSync(propsFile, [
    'storeFile=keystore/mailmind-release.jks',
    `storePassword=${password}`,
    'keyAlias=mailmind',
    `keyPassword=${password}`,
    '',
  ].join('\n'));
}

const gradlew = join(root, win ? 'gradlew.bat' : 'gradlew');
try {
  execFileSync(gradlew, ['--no-daemon', 'testDebugUnitTest', 'assembleRelease'], { cwd: root, stdio: 'inherit', env, shell: win });
} catch {
  fail('Build failed; see the messages above.');
}

const apk = join(root, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!existsSync(apk)) fail(`Build finished but ${apk} is missing.`);
mkdirSync(join(root, 'dist'), { recursive: true });
const out = join(root, 'dist', 'MailMind-widget.apk');
copyFileSync(apk, out);
console.log(`\nDone: ${out}\n`);
