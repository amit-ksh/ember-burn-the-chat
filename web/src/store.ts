// App state. Flow: ask -> scroll (plain chat streams onto it, OpenUI streams in the background)
// -> throwing -> burning -> risen (panels rise from the fire). Follow-ups skip the scroll.
import { create } from 'zustand';
import type { ElementNode } from '@openuidev/react-lang';
import { loadChips, replay, stream } from './api';
import { createUiParser } from './genui/parse';
import { sfx } from './audio';

export type Phase = 'idle' | 'scroll' | 'throwing' | 'burning' | 'risen';

export interface Answer {
  id: number;
  question: string;
  chat: string;
  chatDone: boolean;
  ui: string;
  uiDone: boolean;
  root: ElementNode | null;
  error?: string;
}

interface State {
  phase: Phase;
  current: number | null;
  answers: Record<number, Answer>;
  /** answer ids whose panels are flying back into the fire */
  leaving: number[];
  /** individually burned panels: `${answerId}:${index}` */
  dismissed: Record<string, true>;
  showCode: boolean;
  ask: (question: string, opts?: { viaScroll?: boolean }) => Promise<void>;
  throwScroll: () => void;
  scrollArrived: () => void;
  scrollBurnt: () => void;
  dismissPanel: (key: string) => void;
  leftDone: (answerId: number) => void;
  burnAll: () => void;
  toggleCode: () => void;
}

let nextId = 1;
let abort: AbortController | undefined;

export const useApp = create<State>((set, get) => {
  const patch = (id: number, p: Partial<Answer>) =>
    set((s) => (s.answers[id] ? { answers: { ...s.answers, [id]: { ...s.answers[id], ...p } } } : {}));

  return {
    phase: 'idle',
    current: null,
    answers: {},
    leaving: [],
    dismissed: {},
    showCode: false,

    async ask(question, opts = {}) {
      const q = question.trim();
      if (!q) return;
      const viaScroll = opts.viaScroll ?? true;
      abort?.abort();
      abort = new AbortController();
      const signal = abort.signal;
      const prev = get().current;
      const id = nextId++;
      set((s) => ({
        current: id,
        // panels from the previous answer go back into the fire
        leaving: prev != null && (s.phase === 'risen' || s.phase === 'burning') ? [...s.leaving, prev] : s.leaving,
        phase: viaScroll ? 'scroll' : 'risen',
        answers: { ...s.answers, [id]: { id, question: q, chat: '', chatDone: false, ui: '', uiDone: false, root: null } },
      }));
      if (!viaScroll) sfx.flare();

      const chip = (await loadChips()).find((c) => c.q.toLowerCase() === q.toLowerCase());
      const parse = createUiParser();
      let lastParse = 0;
      const onUi = (full: string) => {
        const now = performance.now();
        if (now - lastParse < 60) return patch(id, { ui: full });
        lastParse = now;
        patch(id, { ui: full, root: parse(full, false) });
      };
      const uiJob = (chip ? replay(chip.ui, onUi, signal, 14, 30) : stream('ui', q, onUi, signal))
        .then((full) => patch(id, { ui: full, uiDone: true, root: parse(full, true) }))
        .catch((e: Error) => {
          if (e.name !== 'AbortError') patch(id, { uiDone: true, error: e.message });
        });
      if (viaScroll) {
        const onChat = (full: string) => patch(id, { chat: full });
        const chatJob = (chip ? replay(chip.chat, onChat, signal) : stream('chat', q, onChat, signal))
          .then(() => patch(id, { chatDone: true }))
          .catch((e: Error) => {
            if (e.name !== 'AbortError') patch(id, { chatDone: true, error: e.message });
          });
        await Promise.all([chatJob, uiJob]);
      } else await uiJob;
    },

    throwScroll() {
      if (get().phase !== 'scroll') return;
      set({ phase: 'throwing' });
      sfx.whoosh();
    },
    scrollArrived() {
      set({ phase: 'burning' });
      sfx.flare();
    },
    scrollBurnt() {
      if (get().phase === 'burning') set({ phase: 'risen' });
    },
    dismissPanel(key) {
      set((s) => ({ dismissed: { ...s.dismissed, [key]: true } }));
    },
    leftDone(answerId) {
      set((s) => ({ leaving: s.leaving.filter((x) => x !== answerId) }));
    },
    burnAll() {
      const cur = get().current;
      if (cur == null || get().phase !== 'risen') return;
      sfx.flare();
      set((s) => ({ leaving: [...s.leaving, cur], current: null, phase: 'idle' }));
    },
    toggleCode() {
      set((s) => ({ showCode: !s.showCode }));
    },
  };
});

export const useCurrent = () => useApp((s) => (s.current != null ? s.answers[s.current] : undefined));
