// Page shell: the 3D canvas plus a small cozy overlay for desktop and phone (ask box, preset
// questions, Toss button, Enter VR, sound, and a "Show OpenUI" drawer with the live program).
import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { XR, createXRStore, noEvents } from '@react-three/xr';
import { canvasInputProps } from '@react-three/uikit';
import { World } from './scene/World';
import { useApp, useCurrent } from './store';
import { loadChips, type Chip } from './api';
import { isMuted, setMuted, startAudio } from './audio';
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

export function App() {
  const [chips, setChips] = useState<Chip[]>([]);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [intro, setIntro] = useState(true);
  const phase = useApp((s) => s.phase);
  const ask = useApp((s) => s.ask);
  const throwScroll = useApp((s) => s.throwScroll);
  const burnAll = useApp((s) => s.burnAll);
  const showCode = useApp((s) => s.showCode);
  const toggleCode = useApp((s) => s.toggleCode);
  const answer = useCurrent();
  const vr = useVrSupported();

  useEffect(() => void loadChips().then(setChips), []);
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
        <div className="brand">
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
          >
            {muted ? 'Sound off' : 'Sound on'}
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
        </div>
      ) : null}

      {showCode ? <CodeDrawer /> : null}

      {answer?.error && phase !== 'scroll' ? (
        <p className="status" role="status">
          The fire sputtered: {answer.error}
        </p>
      ) : phase === 'risen' && answer && !answer.uiDone && !answer.root ? (
        <p className="status" role="status">
          The fire is shaping your answer…
        </p>
      ) : null}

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
          {chips.map((c) => (
            <button key={c.q} className="chip" onClick={() => submit(c.q)}>
              {c.q}
            </button>
          ))}
        </div>
        <form
          className="ask"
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
