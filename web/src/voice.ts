// Voice input via the browser's Web Speech API, where available (Chrome, Edge, Safari; not all XR browsers).
type Rec = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const Ctor = (globalThis as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ??
  (globalThis as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition;

export const voiceSupported = !!Ctor;

/** Listens once. onPartial gets interim text; resolves with the final transcript ('' if nothing heard). */
export function listen(onPartial: (text: string) => void): Promise<string> {
  return new Promise((resolve) => {
    if (!Ctor) return resolve('');
    const rec = new Ctor();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let text = '';
    rec.onresult = (e) => {
      text = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(' ');
      onPartial(text);
    };
    rec.onerror = () => resolve(text);
    rec.onend = () => resolve(text);
    rec.start();
  });
}
