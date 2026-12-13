// Talks to the Ember backend (Bedrock). Preset chips are replayed from /chips.json so they cost nothing.
const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export interface Chip {
  q: string;
  chat: string;
  ui: string;
}

let chips: Promise<Chip[]> | undefined;
export const loadChips = (): Promise<Chip[]> =>
  (chips ??= fetch(`${import.meta.env.BASE_URL}chips.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Chip[]>) : []))
    .catch(() => []));

export class ApiError extends Error {}

/** POSTs a question and calls onText with the full text so far, as it streams. Resolves with the final text. */
export async function stream(route: 'chat' | 'ui', question: string, onText: (full: string) => void, signal: AbortSignal): Promise<string> {
  const res = await fetch(`${API}/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question }),
    signal,
  });
  if (!res.ok || !res.body) throw new ApiError((await res.text().catch(() => '')) || `The fire sputtered (${res.status}).`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += decoder.decode(value, { stream: true });
    onText(full);
  }
  return full;
}

/** Replays stored text as if it were streaming (for the preset chips). */
export async function replay(text: string, onText: (full: string) => void, signal: AbortSignal, charsPerTick = 10, tickMs = 28): Promise<string> {
  for (let i = charsPerTick; i < text.length + charsPerTick; i += charsPerTick) {
    if (signal.aborted) throw new DOMException('aborted', 'AbortError');
    onText(text.slice(0, i));
    await new Promise((r) => setTimeout(r, tickMs));
  }
  return text;
}
