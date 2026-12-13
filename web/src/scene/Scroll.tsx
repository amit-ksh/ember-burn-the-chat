// The parchment scroll: the "normal chatbot" answer streams onto it as a wall of text.
// Grab it and throw it (or flick it, or press "Toss into the fire") and it flies into the fire,
// burns from the edges with a glowing rim, and its embers rise to become the real interface.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Handle } from '@react-three/handle';
import { CanvasTexture, DoubleSide, Group, MathUtils, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import { useApp, useCurrent } from '../store';
import { FIRE_POS, fx } from '../fx';
import { emit } from './Embers';
import { NOISE_GLSL } from './Fire';
import { sfx } from '../audio';

export const SCROLL_HOME = new Vector3(0, 1.1, -0.42);
const W = 0.44;
const H = 0.58;
const CW = 768;
const CH = 1012;

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width > maxW && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

function drawParchment(g: CanvasRenderingContext2D, question: string, chat: string, done: boolean, error?: string) {
  g.clearRect(0, 0, CW, CH);
  const grad = g.createRadialGradient(CW / 2, CH / 2, 100, CW / 2, CH / 2, CW * 0.8);
  grad.addColorStop(0, '#fff6df');
  grad.addColorStop(0.75, '#fbe9c2');
  grad.addColorStop(1, '#f1d39a');
  g.fillStyle = grad;
  g.fillRect(0, 0, CW, CH);
  // soft stains, fixed positions so the page doesn't shimmer while text streams
  for (const [x, y, r] of [
    [120, 200, 90],
    [610, 760, 120],
    [520, 140, 60],
    [180, 860, 70],
  ]) {
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(150,100,50,0.10)');
    s.addColorStop(1, 'rgba(150,100,50,0)');
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // ink border, like the illustration
  g.strokeStyle = '#2b1a12';
  g.lineWidth = 14;
  g.strokeRect(7, 7, CW - 14, CH - 14);
  const pad = 56;
  g.fillStyle = '#6b4423';
  g.font = 'italic 30px Georgia, "Times New Roman", serif';
  const qLines = wrap(g, `“${question}”`, CW - pad * 2).slice(0, 2);
  qLines.forEach((l, i) => g.fillText(l, pad, 84 + i * 38));
  const top = 84 + qLines.length * 38 + 6;
  g.strokeStyle = 'rgba(107,68,35,0.45)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(pad, top);
  g.lineTo(CW - pad, top);
  g.stroke();

  g.fillStyle = '#3a2516';
  g.font = '29px Georgia, "Times New Roman", serif';
  const body = error ? `The fire sputtered: ${error}` : chat || '…';
  const lines = wrap(g, body, CW - pad * 2);
  const lh = 41;
  const maxLines = Math.floor((CH - top - 150) / lh);
  lines.slice(0, maxLines).forEach((l, i) => g.fillText(l, pad, top + 50 + i * lh));
  if (lines.length > maxLines) {
    g.fillText('…', pad, top + 50 + maxLines * lh);
  }
  if (done && !error) {
    g.fillStyle = '#c8362e';
    g.font = 'italic 30px Georgia, "Times New Roman", serif';
    g.textAlign = 'center';
    g.fillText('A wall of text. Throw it into the fire.', CW / 2, CH - 52);
    g.textAlign = 'left';
  }
}

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
uniform sampler2D map;
uniform float uBurn;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec4 c = texture2D(map, vUv);
  // burn from the bottom edges inward, with a ragged noisy front
  float n = fbm(vUv * 5.0) * 0.65 + (1.0 - vUv.y) * 0.25 + abs(vUv.x - 0.5) * 0.2;
  float edge = uBurn * 1.25;
  if (n < edge - 0.02) discard;
  float rim = 1.0 - smoothstep(0.0, 0.07, n - edge);
  vec3 charred = mix(c.rgb, vec3(0.12, 0.06, 0.02), smoothstep(0.0, 0.12, 0.12 - (n - edge)) * step(0.001, uBurn));
  vec3 glow = vec3(1.0, 0.45, 0.08) * 2.5;
  gl_FragColor = vec4(mix(charred * 0.92, glow, rim * step(0.001, uBurn)), 1.0);
}`;

export function Scroll() {
  const answer = useCurrent();
  const phase = useApp((s) => s.phase);
  const throwScroll = useApp((s) => s.throwScroll);
  const scrollArrived = useApp((s) => s.scrollArrived);
  const scrollBurnt = useApp((s) => s.scrollBurnt);
  const group = useRef<Group>(null);
  const dragging = useRef(false);
  const history = useRef<{ t: number; p: Vector3 }[]>([]);
  const flight = useRef<{ from: Vector3; t: number } | null>(null);

  const { canvas, texture, mat } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = CW;
    canvas.height = CH;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const mat = new ShaderMaterial({ uniforms: { map: { value: texture }, uBurn: { value: 0 } }, vertexShader: vert, fragmentShader: frag, side: DoubleSide });
    return { canvas, texture, mat };
  }, []);

  // redraw as the chat streams; a little paper rustle now and then
  const lastLen = useRef(0);
  useEffect(() => {
    if (!answer) return;
    drawParchment(canvas.getContext('2d')!, answer.question, answer.chat, answer.chatDone, answer.error);
    texture.needsUpdate = true;
    if (answer.chat.length - lastLen.current > 60) {
      lastLen.current = answer.chat.length;
      sfx.paper();
    }
  }, [answer?.question, answer?.chat, answer?.chatDone, answer?.error, canvas, texture, answer]);

  // a new question: reset the scroll to its spot in front of the chair
  useEffect(() => {
    if (!answer || !group.current) return;
    group.current.position.copy(SCROLL_HOME);
    group.current.rotation.set(0, 0, 0);
    group.current.scale.setScalar(0.2);
    mat.uniforms.uBurn.value = 0;
    flight.current = null;
    lastLen.current = 0;
  }, [answer?.id, mat, answer]);

  const visible = !!answer && (phase === 'scroll' || phase === 'throwing' || phase === 'burning');
  const tmp = useMemo(() => new Vector3(), []);

  useFrame(({ clock }, rawDt) => {
    const g = group.current;
    if (!g || !visible) return;
    const dt = Math.min(rawDt, 0.05);
    if (phase === 'scroll') {
      g.scale.setScalar(MathUtils.damp(g.scale.x, 1, 6, dt));
      if (!dragging.current) {
        // float gently, drift home if it was dropped somewhere
        tmp.copy(SCROLL_HOME).setY(SCROLL_HOME.y + Math.sin(clock.elapsedTime * 1.3) * 0.008);
        g.position.lerp(tmp, 1 - Math.exp(-3 * dt));
        g.rotation.z = MathUtils.damp(g.rotation.z, Math.sin(clock.elapsedTime * 0.9) * 0.015, 4, dt);
      }
    } else if (phase === 'throwing') {
      if (!flight.current) flight.current = { from: g.position.clone(), t: 0 };
      const f = flight.current;
      f.t = Math.min(1, f.t + dt / 0.8);
      const e = f.t * f.t * (3 - 2 * f.t);
      // a lobbed arc into the fireplace
      const mid = tmp.copy(f.from).lerp(FIRE_POS, 0.5);
      mid.y = Math.max(f.from.y, FIRE_POS.y) + 0.5;
      const a = f.from.clone().lerp(mid, e);
      const b = mid.clone().lerp(FIRE_POS, e);
      g.position.copy(a.lerp(b, e));
      g.rotation.x = -e * 1.1;
      g.rotation.z = e * 0.6;
      g.scale.setScalar(1 - e * 0.35);
      if (f.t >= 1) scrollArrived();
    } else if (phase === 'burning') {
      const u = mat.uniforms.uBurn;
      u.value = Math.min(1, u.value + dt / 1.4);
      fx.flare = Math.max(fx.flare, 1 - u.value * 0.5);
      emit(g.position, 4, { spread: 0.35, speed: 0.9, lifetime: 2.2, size: 1.3 });
      if (u.value >= 1) scrollBurnt();
    }
  });

  if (!visible) return null;
  return (
    <group ref={group} position={SCROLL_HOME}>
      <Handle
        targetRef={group}
        translate={phase === 'scroll'}
        rotate={false}
        scale={false}
        multitouch={false}
        apply={(state, target) => {
          if (phase !== 'scroll') return;
          target.position.copy(state.current.position);
          const now = performance.now();
          if (state.first) {
            dragging.current = true;
            history.current = [];
          }
          history.current.push({ t: now, p: state.current.position.clone() });
          history.current = history.current.filter((h) => now - h.t < 140);
          if (state.last) {
            dragging.current = false;
            const first = history.current[0];
            const dtS = first ? (now - first.t) / 1000 : 0;
            const v = first && dtS > 0.01 ? state.current.position.clone().sub(first.p).divideScalar(dtS) : new Vector3();
            const nearFire = state.current.position.distanceTo(FIRE_POS) < 1.3;
            const moved = state.current.position.clone().sub(state.initial.position);
            // a flick (any direction but down), or dragging it clearly up/away and letting go, throws it;
            // aim assist does the rest
            const flicked = v.length() > 0.6 && v.y > -0.4;
            const pulled = moved.y > 0.1 || moved.z < -0.15;
            if (nearFire || flicked || pulled) throwScroll();
          }
        }}
      >
        <mesh material={mat}>
          <planeGeometry args={[W, H, 1, 1]} />
        </mesh>
      </Handle>
      {/* wooden rods top and bottom */}
      {[H / 2 + 0.012, -H / 2 - 0.012].map((y) => (
        <group key={y} position-y={y}>
          <mesh rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.018, 0.018, W + 0.05, 12]} />
            <meshStandardMaterial color="#5a3720" roughness={0.6} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position-x={s * (W / 2 + 0.035)}>
              <sphereGeometry args={[0.024, 12, 10]} />
              <meshStandardMaterial color="#3d2414" roughness={0.5} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
