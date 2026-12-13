// Pre-generates answers for the preset chips into web/public/chips.json, so visitors who tap a
// chip cost nothing: the frontend replays the stored text as a stream. Run: pnpm gen:chips
import { writeFileSync } from 'node:fs';

process.env.AWS_PROFILE = 'actionbox-app';
const { streamText, UI_MODEL, CHAT_MODEL } = await import('../src/model.js');
const { loadUiPrompt, CHAT_PROMPT } = await import('../src/app.js');

export const CHIPS = [
  'Plan a cozy 3-day trip to Tokyo',
  'Compare 3 budget laptops for students',
  'Make me a pasta recipe for 4',
  'A 20-minute home workout',
  'How do I start a sourdough starter?',
  'Plan my weekend study schedule',
];

const collect = async (gen: AsyncGenerator<string>) => {
  let s = '';
  for await (const t of gen) s += t;
  return s;
};

const prompt = await loadUiPrompt();
const out = [];
for (const q of CHIPS) {
  const [chat, ui] = await Promise.all([collect(streamText(CHAT_MODEL, CHAT_PROMPT, q, 220)), collect(streamText(UI_MODEL, prompt, `Question: ${q}`, 1000, true))]);
  out.push({ q, chat: chat.trim(), ui: ui.trim() });
  console.log(`✓ ${q} (${ui.length} chars of OpenUI Lang)`);
}
writeFileSync(new URL('../../web/public/chips.json', import.meta.url), JSON.stringify(out, null, 1));
