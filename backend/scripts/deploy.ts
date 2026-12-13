// Deploys the backend to AWS Lambda (us-east-1, arm64) with a public streaming Function URL.
// Uses the actionbox-app profile (override EMBER_AWS_PROFILE=actionbox-dev; nothing else is accepted).
// Execution role: ember-backend-role (Bedrock invoke for Nova + Claude only). No secrets: Bedrock uses the role.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import AdmZip from 'adm-zip';

const REGION = 'us-east-1';
const ALLOWED_PROFILES = ['actionbox-app', 'actionbox-dev'];
const PROFILE = process.env.EMBER_AWS_PROFILE ?? 'actionbox-app';
if (!ALLOWED_PROFILES.includes(PROFILE)) throw new Error(`Refusing AWS profile "${PROFILE}". Allowed: ${ALLOWED_PROFILES.join(', ')}`);
const NAME = 'ember-backend';
const ROLE = 'ember-backend-role';
const MAX_CONCURRENCY = '5'; // cost guard: at most 5 requests run at once
const root = new URL('..', import.meta.url);
const path = (rel: string) => new URL(rel, root).pathname.replace(/^\/([A-Z]:)/, '$1');

const aws = (args: string[], quiet = false) =>
  execFileSync('aws', [...args, '--profile', PROFILE, '--region', REGION, '--output', 'json'], { encoding: 'utf8', stdio: quiet ? ['ignore', 'pipe', 'ignore'] : ['ignore', 'pipe', 'inherit'] });
const tryAws = (args: string[]) => {
  try {
    return aws(args, true);
  } catch {
    return undefined;
  }
};

// 1. Bundle (the AWS SDK is bundled so the version is pinned) and zip with the prompt.
const out = await build({
  entryPoints: [path('src/lambda.ts')],
  bundle: true,
  minify: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  write: false,
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
const zip = new AdmZip();
zip.addFile('dist/index.mjs', Buffer.from(out.outputFiles[0]!.contents));
zip.addFile('prompts/ui-system.txt', readFileSync(path('prompts/ui-system.txt')));
const zipBuf = zip.toBuffer();
console.log(`bundle: ${(zipBuf.length / 1024).toFixed(0)} KB`);

// 2. Environment: model ids and spend caps only (pass-through if set in the shell).
const env: Record<string, string> = {};
for (const k of ['UI_MODEL_ID', 'CHAT_MODEL_ID', 'RATE_LIMIT', 'DAILY_CALL_CAP']) if (process.env[k]) env[k] = process.env[k]!;

const tmp = mkdtempSync(join(tmpdir(), 'ember-'));
try {
  const zipPath = join(tmp, 'fn.zip');
  const envPath = join(tmp, 'env.json');
  writeFileSync(zipPath, zipBuf);
  writeFileSync(envPath, JSON.stringify({ Variables: env }));

  // 3. Create or update the function.
  const account = JSON.parse(aws(['sts', 'get-caller-identity'])).Account as string;
  const exists = tryAws(['lambda', 'get-function', '--function-name', NAME]);
  if (!exists) {
    aws(['lambda', 'create-function', '--function-name', NAME, '--runtime', 'nodejs22.x', '--architectures', 'arm64', '--handler', 'dist/index.handler', '--role', `arn:aws:iam::${account}:role/${ROLE}`, '--zip-file', `fileb://${zipPath}`, '--timeout', '45', '--memory-size', '256', '--environment', `file://${envPath}`]);
    aws(['lambda', 'wait', 'function-active-v2', '--function-name', NAME]);
  } else {
    aws(['lambda', 'update-function-code', '--function-name', NAME, '--zip-file', `fileb://${zipPath}`]);
    aws(['lambda', 'wait', 'function-updated-v2', '--function-name', NAME]);
    aws(['lambda', 'update-function-configuration', '--function-name', NAME, '--environment', `file://${envPath}`, '--timeout', '45']);
    aws(['lambda', 'wait', 'function-updated-v2', '--function-name', NAME]);
  }
  // Reserved concurrency needs spare account concurrency; skip quietly if the account can't spare it.
  if (!tryAws(['lambda', 'put-function-concurrency', '--function-name', NAME, '--reserved-concurrent-executions', MAX_CONCURRENCY])) {
    console.log('note: reserved concurrency not set (account limit); the in-app daily cap still guards spend');
  }

  // 4. Public streaming Function URL (spend is guarded inside the app).
  const cors = 'AllowOrigins=*,AllowMethods=POST,AllowHeaders=content-type,MaxAge=86400';
  let url = tryAws(['lambda', 'get-function-url-config', '--function-name', NAME]);
  if (!url) {
    url = aws(['lambda', 'create-function-url-config', '--function-name', NAME, '--auth-type', 'NONE', '--invoke-mode', 'RESPONSE_STREAM', '--cors', cors]);
    tryAws(['lambda', 'add-permission', '--function-name', NAME, '--statement-id', 'public-url', '--action', 'lambda:InvokeFunctionUrl', '--principal', '*', '--function-url-auth-type', 'NONE']);
    tryAws(['lambda', 'add-permission', '--function-name', NAME, '--statement-id', 'public-url-invoke', '--action', 'lambda:InvokeFunction', '--principal', '*', '--invoked-via-function-url']);
  }
  console.log(`deployed: ${JSON.parse(url).FunctionUrl}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
