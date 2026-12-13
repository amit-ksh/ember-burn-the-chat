// Manual check: pnpm exec tsx scripts/try.ts "question" -> prints the UI program, chat text and timing.
process.env.AWS_PROFILE = 'actionbox-app';
process.env.LOG_USAGE = '1';
const { streamText, UI_MODEL, CHAT_MODEL } = await import('../src/model.js');
const { loadUiPrompt, CHAT_PROMPT } = await import('../src/app.js');
const q = process.argv[2] ?? 'Make me a pasta recipe for 4';
const t0 = Date.now();
let first = 0;
let out = '';
for await (const t of streamText(UI_MODEL, await loadUiPrompt(), `Question: ${q}`, 1000, true)) {
  if (!first) first = Date.now() - t0;
  out += t;
}
console.log(out, `\nui: first token ${first}ms, total ${Date.now() - t0}ms`);
const t1 = Date.now();
let chat = '';
for await (const t of streamText(CHAT_MODEL, CHAT_PROMPT, q, 220)) chat += t;
console.log(chat, `\nchat total ${Date.now() - t1}ms`);
