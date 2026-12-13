// Page shell: the 3D canvas plus a small cozy overlay for desktop and phone (ask box, preset
// questions, Toss button, Enter VR, sound, and a "Show OpenUI" drawer with the live program).
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import { XR, createXRStore, noEvents } from '@react-three/xr';
import { canvasInputProps } from '@react-three/uikit';
import { World } from './scene/World';
import { useApp, useCurrent } from './store';
import { loadChips, type Chip } from './api';
import { isMuted, setMuted, sfx, startAudio } from './audio';
import { FIRE_POS, flare, hints } from './fx';
import { emit } from './scene/Embers';
import { listen, voiceSupported } from './voice';
import { stripFences } from './genui/parse';

const xr = createXRStore({ foveation: 1, frameRate: 'high' });

function useVrSupported() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    // check a few times: emulators and some browsers expose WebXR a moment after load
    const check = () => void navigator.xr?.isSessionSupported('immersive-vr').then((v) => v && setOk(true)).catch(() => {});
    const timers = [0, 600, 1500, 3500].map((ms) => setTimeout(check, ms));
    navigator.xr?.addEventListener?.('devicechange', check);
    return () => {
      timers.forEach(clearTimeout);
      navigator.xr?.removeEventListener?.('devicechange', check);
    };
  }, []);
  return ok;
}

function CodeDrawer() {
  const answer = useCurrent();
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [answer?.ui]);
  return (
    <aside className="code">
      <header>
        OpenUI Lang <span>{answer ? (answer.uiDone ? 'complete' : 'streaming…') : 'waiting'}</span>
      </header>
      <pre ref={ref}>{answer ? stripFences(answer.ui) || '…' : 'Ask something to see the program the model writes.'}</pre>
    </aside>
  );
}

/** A little label that follows the cursor and says what clicking the hovered prop does. */
function Hint() {
  const hint = useSyncExternalStore(hints.sub, hints.get);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (ref.current) ref.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  return (
    <div ref={ref} className={`hint ${hint ? 'on' : ''}`} aria-hidden="true">
      {hint}
    </div>
  );
}

const SoundIcon = ({ off }: { off: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4Z" />
    {off ? <path stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="m16 9 5 6m0-6-5 6" /> : <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />}
  </svg>
);

export function App() {
  const [chips, setChips] = useState<Chip[]>([]);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [intro, setIntro] = useState(true);
  const [sent, setSent] = useState(false);
  const phase = useApp((s) => s.phase);
  const ask = useApp((s) => s.ask);
  const throwScroll = useApp((s) => s.throwScroll);
  const burnAll = useApp((s) => s.burnAll);
  const showCode = useApp((s) => s.showCode);
  const toggleCode = useApp((s) => s.toggleCode);
  const answer = useCurrent();
  const vr = useVrSupported();

  useEffect(() => void loadChips().then(setChips), []);
  // every page button gets a soft click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest?.('button:not(:disabled)')) sfx.click();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  useEffect(() => {
    const first = () => startAudio();
    window.addEventListener('pointerdown', first, { once: true });
    window.addEventListener('keydown', first, { once: true });
    return () => {
      window.removeEventListener('pointerdown', first);
      window.removeEventListener('keydown', first);
    };
  }, []);

  const submit = (q: string) => {
    startAudio();
    setIntro(false);
    setText('');
    setSent(true);
    emit(FIRE_POS, 25, { spread: 0.35, speed: 0.7, lifetime: 1.2 });
    void ask(q);
  };

  return (
    <>
      <Canvas
        className="canvas"
        events={noEvents}
        {...canvasInputProps}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        dpr={[1, 2]}
        camera={{ position: [0, 1.15, 0.35], fov: 62, near: 0.03, far: 40 }}
      >
        <XR store={xr}>
          <World />
        </XR>
      </Canvas>

      <div className="top">
        <div
          className="brand"
          role="button"
          tabIndex={0}
          title="Poke the fire"
          onClick={() => {
            startAudio();
            flare(0.6);
            sfx.flare();
            emit(FIRE_POS, 35, { spread: 0.4, speed: 0.9, lifetime: 1.4 });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') (e.currentTarget as HTMLElement).click();
          }}
        >
          <h1>Ember</h1>
          <p>Burn the chat.</p>
        </div>
        <div className="actions">
          <button className="ghost" onClick={toggleCode} aria-pressed={showCode}>
            {showCode ? 'Hide OpenUI' : 'Show OpenUI'}
          </button>
          <button
            className="ghost"
            onClick={() => {
              startAudio();
              setMuted(!muted);
              setMutedState(!muted);
            }}
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            key={muted ? 'off' : 'on'}
          >
            <SoundIcon off={muted} /> {muted ? 'Sound off' : 'Sound on'}
          </button>
          {vr ? (
            <button
              className="primary"
              onClick={() => {
                startAudio();
                setIntro(false);
                void xr.enterVR();
              }}
            >
              Enter VR
            </button>
          ) : null}
        </div>
      </div>

      {intro && phase === 'idle' ? (
        <div className="intro">
          <h2>Pull up a chair by the fire.</h2>
          <p>Ask anything. You'll get a wall of chat text, like every chatbot. Throw it into the fire, and watch it come back as something you can actually use.</p>
          <p className="tip">Psst: poke things in the room. The cat likes it.</p>
        </div>
      ) : null}

      {showCode ? <CodeDrawer /> : null}

      {answer?.error && phase !== 'scroll' ? (
        <p className="status" role="status">
          The fire sputtered: {answer.error}
        </p>
      ) : phase === 'risen' && answer && !answer.uiDone && !answer.root ? (
        <p className="status" role="status">
          The fire is shaping your answer<span className="dots" />
        </p>
      ) : null}

      <Hint />

      <div className="dock">
        {phase === 'scroll' && answer ? (
          <button className="toss" onClick={throwScroll} disabled={!answer.chat && !answer.error}>
            Toss it into the fire
            <small>or grab the scroll and flick it</small>
          </button>
        ) : null}
        {phase === 'risen' ? (
          <button className="ghost small" onClick={burnAll}>
            Burn it all, start over
          </button>
        ) : null}
        <div className="chips">
          {chips.map((c, i) => (
            <button key={c.q} className="chip" style={{ '--i': i } as CSSProperties} onClick={() => submit(c.q)}>
              {c.q}
            </button>
          ))}
        </div>
        <form
          className={`ask ${sent ? 'sent' : ''} ${text.trim() ? 'typing' : ''}`}
          onAnimationEnd={() => setSent(false)}
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) submit(text);
          }}
        >
          <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={listening ? 'Listening…' : 'Ask the fire anything…'} aria-label="Your question" />
          {voiceSupported ? (
            <button
              type="button"
              className={`mic ${listening ? 'on' : ''}`}
              aria-label="Speak your question"
              onClick={() => {
                startAudio();
                setListening(true);
                void listen(setText).then((q) => {
                  setListening(false);
                  if (q.trim()) submit(q);
                });
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
              </svg>
            </button>
          ) : null}
          <button type="submit" className="primary">
            Ask
          </button>
        </form>
      </div>
    </>
  );
}
