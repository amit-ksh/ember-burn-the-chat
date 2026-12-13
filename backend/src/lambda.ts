// AWS Lambda entry: a Function URL with response streaming, so text and OpenUI Lang stream to the cabin.
// CORS is handled by the Function URL config (see scripts/deploy.ts).
import type { LambdaFunctionURLEvent } from 'aws-lambda';
import type { Writable } from 'node:stream';
import { handle, HttpError } from './app.js';

declare const awslambda: {
  streamifyResponse(fn: (event: LambdaFunctionURLEvent, stream: Writable) => Promise<void>): unknown;
  HttpResponseStream: { from(stream: Writable, meta: { statusCode: number; headers?: Record<string, string> }): Writable };
};

export const handler = awslambda.streamifyResponse(async (event, responseStream) => {
  // Wait for the stream to flush: returning first makes the Function URL answer 502.
  const reply = (statusCode: number, text: string) =>
    new Promise<void>((resolve) => {
      const s = awslambda.HttpResponseStream.from(responseStream, { statusCode, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      s.on('finish', () => resolve());
      s.write(text);
      s.end();
    });
  if (event.requestContext.http.method !== 'POST') return reply(405, 'POST only');
  const body = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '');
  try {
    const stream = await handle(event.rawPath, body, event.requestContext.http.sourceIp);
    const out = awslambda.HttpResponseStream.from(responseStream, { statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    for await (const text of stream) out.write(text);
    out.end();
  } catch (error) {
    if (error instanceof HttpError) return reply(error.status, error.message);
    console.error(error);
    reply(502, 'Upstream error');
  }
});
