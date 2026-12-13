// Builds and deploys the site to a private S3 bucket behind CloudFront (HTTPS, which WebXR needs).
// Account actionbox-app (override EMBER_AWS_PROFILE=actionbox-dev; nothing else is accepted).
// First run creates the bucket, origin access control and distribution, and remembers them in .deploy.json.
// Usage: VITE_API_URL=https://...lambda-url... pnpm deploy:site
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ALLOWED = ['actionbox-app', 'actionbox-dev'];
const PROFILE = process.env.EMBER_AWS_PROFILE ?? 'actionbox-app';
if (!ALLOWED.includes(PROFILE)) throw new Error(`Refusing AWS profile "${PROFILE}"`);
const REGION = 'us-east-1';
const root = new URL('..', import.meta.url);
const p = (rel: string) => new URL(rel, root).pathname.replace(/^\/([A-Z]:)/, '$1');
const statePath = p('.deploy.json');
const state: { bucket?: string; oacId?: string; distributionId?: string; domain?: string } = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
const save = () => writeFileSync(statePath, JSON.stringify(state, null, 2));

const aws = (args: string[]) => execFileSync('aws', [...args, '--profile', PROFILE, '--region', REGION, '--output', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const tmp = mkdtempSync(join(tmpdir(), 'ember-site-'));
const file = (name: string, data: unknown) => {
  const f = join(tmp, name);
  writeFileSync(f, JSON.stringify(data));
  return `file://${f}`;
};

try {
  if (!process.env.VITE_API_URL) throw new Error('Set VITE_API_URL to the backend Function URL');
  execFileSync('pnpm', ['exec', 'tsc', '--noEmit'], { cwd: p('.'), stdio: 'inherit', shell: true });
  execFileSync('pnpm', ['exec', 'vite', 'build'], { cwd: p('.'), stdio: 'inherit', shell: true, env: process.env });

  const account = JSON.parse(aws(['sts', 'get-caller-identity'])).Account as string;
  state.bucket ??= `ember-site-${account}`;
  try {
    aws(['s3api', 'head-bucket', '--bucket', state.bucket]);
  } catch {
    aws(['s3api', 'create-bucket', '--bucket', state.bucket]);
    aws(['s3api', 'put-public-access-block', '--bucket', state.bucket, '--public-access-block-configuration', 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true']);
    console.log(`created bucket ${state.bucket}`);
  }
  save();

  if (!state.oacId) {
    const oac = JSON.parse(aws(['cloudfront', 'create-origin-access-control', '--origin-access-control-config', file('oac.json', { Name: `${state.bucket}-oac`, SigningProtocol: 'sigv4', SigningBehavior: 'always', OriginAccessControlOriginType: 's3' })]));
    state.oacId = oac.OriginAccessControl.Id;
    save();
  }

  if (!state.distributionId) {
    const config = {
      CallerReference: `ember-${Date.now()}`,
      Comment: 'Ember - Burn the Chat',
      Enabled: true,
      DefaultRootObject: 'index.html',
      PriceClass: 'PriceClass_100',
      HttpVersion: 'http2and3',
      Origins: { Quantity: 1, Items: [{ Id: 's3', DomainName: `${state.bucket}.s3.${REGION}.amazonaws.com`, S3OriginConfig: { OriginAccessIdentity: '' }, OriginAccessControlId: state.oacId }] },
      DefaultCacheBehavior: {
        TargetOriginId: 's3',
        ViewerProtocolPolicy: 'redirect-to-https',
        CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6', // AWS managed CachingOptimized
        Compress: true,
        AllowedMethods: { Quantity: 2, Items: ['GET', 'HEAD'], CachedMethods: { Quantity: 2, Items: ['GET', 'HEAD'] } },
      },
    };
    const d = JSON.parse(aws(['cloudfront', 'create-distribution', '--distribution-config', file('dist.json', config)]));
    state.distributionId = d.Distribution.Id;
    state.domain = d.Distribution.DomainName;
    save();
    console.log(`created distribution ${state.distributionId} (${state.domain})`);
  }

  // Only this distribution may read the bucket.
  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'CloudFrontRead',
        Effect: 'Allow',
        Principal: { Service: 'cloudfront.amazonaws.com' },
        Action: 's3:GetObject',
        Resource: `arn:aws:s3:::${state.bucket}/*`,
        Condition: { StringEquals: { 'AWS:SourceArn': `arn:aws:cloudfront::${account}:distribution/${state.distributionId}` } },
      },
    ],
  };
  aws(['s3api', 'put-bucket-policy', '--bucket', state.bucket, '--policy', file('policy.json', policy)]);

  // Hashed assets cache for a year; the page and chips are always revalidated.
  const dist = p('dist');
  aws(['s3', 'sync', dist, `s3://${state.bucket}`, '--delete', '--exclude', 'index.html', '--exclude', 'chips.json', '--cache-control', 'public,max-age=31536000,immutable']);
  for (const f of ['index.html', 'chips.json']) aws(['s3', 'cp', join(dist, f), `s3://${state.bucket}/${f}`, '--cache-control', 'no-cache']);
  aws(['cloudfront', 'create-invalidation', '--distribution-id', state.distributionId!, '--paths', '/index.html', '/chips.json', '/']);
  console.log(`deployed: https://${state.domain}/`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
