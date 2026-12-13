// Bedrock streaming via the model-agnostic Converse API. Defaults are Amazon Nova (cheapest, no
// extra access form): Nova 2 Lite writes the OpenUI Lang, Nova Lite the plain chat scroll.
// Claude (e.g. us.anthropic.claude-haiku-4-5-20251001-v1:0) works too once the account's
// Anthropic use-case form is submitted; set UI_MODEL_ID / CHAT_MODEL_ID.
// Locally the SDK uses AWS_PROFILE (local.ts sets actionbox-app); in Lambda, the role's credentials.
import { BedrockRuntimeClient, ConverseStreamCommand, type SystemContentBlock } from '@aws-sdk/client-bedrock-runtime';

export const UI_MODEL = process.env.UI_MODEL_ID ?? 'us.amazon.nova-2-lite-v1:0';
export const CHAT_MODEL = process.env.CHAT_MODEL_ID ?? 'us.amazon.nova-lite-v1:0';
const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION ?? 'us-east-1' });

/** Streams the model's text. `cache` adds a prompt-cache point after the system prompt. */
export async function* streamText(modelId: string, system: string, user: string, maxTokens: number, cache = false): AsyncGenerator<string> {
  const systemBlocks: SystemContentBlock[] = [{ text: system }];
  if (cache) systemBlocks.push({ cachePoint: { type: 'default' } });
  const res = await client.send(
    new ConverseStreamCommand({
      modelId,
      system: systemBlocks,
      messages: [{ role: 'user', content: [{ text: user }] }],
      inferenceConfig: { maxTokens, temperature: 0.6 },
    }),
  );
  for await (const event of res.stream ?? []) {
    const text = event.contentBlockDelta?.delta?.text;
    if (text) yield text;
    if (event.metadata?.usage && process.env.LOG_USAGE) console.log('usage', JSON.stringify(event.metadata.usage));
  }
}
