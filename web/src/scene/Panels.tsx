// Panels rise out of the fire on ember trails and settle in an arc around the chair. Each hangs
// from a little wooden rod you can grab to move it; drop or flick it into the fire to burn it.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Handle } from '@react-three/handle';
import { signal } from '@preact/signals-core';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { useXR } from '@react-three/xr';
import type { ElementNode } from '@openuidev/react-lang';
import { useApp } from '../store';
import { panelsOf } from '../genui/parse';
import { FIRE_POS, flare, panelWorldPos } from '../fx';
import { emit } from './Embers';
import { PanelView } from './PanelView';
import { sfx } from '../audio';

export const HEAD = new Vector3(0, 1.15, 0.35);

/** Where panel i of n settles: an arc around the chair (in VR you can turn your head; on a screen
 * the arc moves back until it fits the view), or a 2x2 grid on portrait screens. */
function slot(i: number, n: number, view: { portrait: boolean; xr: boolean; aspect: number; fov: number }) {
  if (view.portrait) {
    const col = n === 1 ? 0 : i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    return { pos: new Vector3(col * 0.31, 1.68 - row * 0.66, -1.55), rotY: 0 };
  }
  const halfW = 0.3; // half a panel, meters
  const gap = 0.07;
  let r = 1.3;
  let step = 2 * Math.asin((halfW + gap / 2) / r);
  if (!view.xr) {
    const halfFov = Math.atan(Math.tan(((view.fov / 2) * Math.PI) / 180) * view.aspect) - 0.05;
    while (r < 2.6 && ((n - 1) / 2) * step + Math.atan(halfW / r) > halfFov) {
      r += 0.05;
      step = 2 * Math.asin((halfW + gap / 2) / r);
    }
  }
  const a = (i - (n - 1) / 2) * step;
  const y = 1.52 + (r - 1.3) * 0.12;
  return { pos: new Vector3(HEAD.x + Math.sin(a) * r, y, HEAD.z - Math.cos(a) * r), rotY: -a };
}

const ease = (t: number) => t * t * (3 - 2 * t);
const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpC = new Vector3();

function bezier(from: Vector3, ctrl: Vector3, to: Vector3, t: number, out: Vector3) {
  tmpA.copy(from).lerp(ctrl, t);
  tmpB.copy(ctrl).lerp(to, t);
  return out.copy(tmpA).lerp(tmpB, t);
}

function PanelSlot({ id, node, index, count, leaving, onGone }: { id: string; node: ElementNode; index: number; count: number; leaving: boolean; onGone?: () => void }) {
  const size = useThree((s) => s.size);
  const fov = useThree((s) => (s.camera as PerspectiveCamera).fov);
  const xr = useXR((s) => !!s.session);
  const group = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const opacity = useMemo(() => signal(0), []);
  const { pos: target, rotY } = slot(index, count, { portrait: size.width < size.height, xr, aspect: size.width / size.height, fov });
  const st = useRef({ mode: (leaving ? 'burning' : 'rising') as 'rising' | 'idle' | 'burning' | 'gone', t: leaving ? 0 : -index * 0.28, from: new Vector3(), moved: false, chimed: false });
  const dragging = useRef(false);
  const history = useRef<{ t: number; p: Vector3 }[]>([]);
  const dismissPanel = useApp((s) => s.dismissPanel);

  useEffect(() => {
    const g = group.current!;
    if (leaving) {
      g.position.copy(panelWorldPos.get(id) ?? target);
      g.rotation.y = rotY;
      opacity.value = 1;
      st.current.from.copy(g.position);
    } else {
      g.position.copy(FIRE_POS);
      g.scale.setScalar(0.12);
    }
    return () => void panelWorldPos.delete(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const burn = () => {
    if (st.current.mode === 'burning' || st.current.mode === 'gone') return;
    st.current.mode = 'burning';
    st.current.t = 0;
    st.current.from.copy(group.current!.position);
    sfx.whoosh();
  };

  useFrame(({ clock }, rawDt) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const s = st.current;
    if (s.mode === 'rising') {
      s.t += dt / 1.25;
      if (s.t < 0) return;
      if (!s.chimed) {
        s.chimed = true;
        sfx.chime(index);
        flare(0.45);
      }
      const t = Math.min(1, s.t);
      const e = ease(t);
      tmpC.copy(FIRE_POS).lerp(target, 0.35).setY(target.y + 0.35);
      bezier(FIRE_POS, tmpC, target, e, g.position);
      g.rotation.y = rotY * e;
      g.scale.setScalar(0.12 + 0.88 * e);
      opacity.value = Math.min(1, t * 1.6);
      if (t < 0.92) emit(g.position, 3, { target, spread: 0.08, speed: 0.4, lifetime: 1.1, size: 0.9 });
      if (t >= 1) s.mode = 'idle';
    } else if (s.mode === 'idle') {
      if (inner.current) inner.current.position.y = Math.sin(clock.elapsedTime * 1.1 + index * 1.7) * 0.006;
      // keep the slot up to date if the screen rotates, unless the user moved the panel
      if (!s.moved && !dragging.current) g.position.lerp(target, 1 - Math.exp(-4 * dt));
    } else if (s.mode === 'burning') {
      s.t = Math.min(1, s.t + dt / 0.75);
      const e = ease(s.t);
      tmpC.copy(s.from).lerp(FIRE_POS, 0.5);
      tmpC.y = Math.max(s.from.y, FIRE_POS.y) + 0.25;
      bezier(s.from, tmpC, FIRE_POS, e, g.position);
      g.scale.setScalar(1 - 0.85 * e);
      g.rotation.x = -e * 0.9;
      opacity.value = 1 - e;
      if (s.t > 0.75) emit(g.position, 6, { spread: 0.25, speed: 0.9, lifetime: 1.6, size: 1.2 });
      if (s.t >= 1) {
        s.mode = 'gone';
        flare(0.6);
        g.visible = false;
        if (!leaving) dismissPanel(id);
        onGone?.();
      }
    }
    if (s.mode !== 'gone') panelWorldPos.set(id, g.position.clone());
  });

  return (
    <group ref={group}>
      <group ref={inner}>
        <Handle
          targetRef={group}
          rotate={false}
          scale={false}
          multitouch={false}
          apply={(state, tgt) => {
            if (st.current.mode !== 'idle') return;
            tgt.position.copy(state.current.position);
            const now = performance.now();
            if (state.first) {
              dragging.current = true;
              st.current.moved = true;
              history.current = [];
            }
            history.current.push({ t: now, p: state.current.position.clone() });
            history.current = history.current.filter((h) => now - h.t < 140);
            if (state.last) {
              dragging.current = false;
              const f = history.current[0];
              const dtS = f ? (now - f.t) / 1000 : 0;
              const v = f && dtS > 0.01 ? state.current.position.clone().sub(f.p).divideScalar(dtS) : new Vector3();
              const nearFire = state.current.position.distanceTo(FIRE_POS) < 1.2;
              if (nearFire || (v.length() > 1.2 && (v.y < -0.5 || v.z < -0.8))) burn();
            }
          }}
        >
          {/* the wooden hanging rod: the grab handle */}
          <group position-y={0.03}>
            <mesh rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.011, 0.011, 0.62, 10]} />
              <meshStandardMaterial color="#5a3720" roughness={0.6} />
            </mesh>
            {[-1, 1].map((x) => (
              <mesh key={x} position-x={x * 0.32}>
                <sphereGeometry args={[0.017, 10, 8]} />
                <meshStandardMaterial color="#3d2414" roughness={0.5} />
              </mesh>
            ))}
            <mesh>
              <boxGeometry args={[0.68, 0.09, 0.06]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        </Handle>
        <PanelView node={node} opacity={opacity} onToss={burn} />
      </group>
    </group>
  );
}

/** Panels of an answer that is going back into the fire. */
function Leaving({ answerId }: { answerId: number }) {
  const answer = useApp((s) => s.answers[answerId]);
  const dismissed = useApp((s) => s.dismissed);
  const leftDone = useApp((s) => s.leftDone);
  useEffect(() => {
    const t = setTimeout(() => leftDone(answerId), 1100);
    return () => clearTimeout(t);
  }, [answerId, leftDone]);
  const panels = panelsOf(answer?.root ?? null);
  return (
    <>
      {panels.map((node, i) => {
        const id = `${answerId}:${i}`;
        return dismissed[id] ? null : <PanelSlot key={`leave-${id}`} id={id} node={node} index={i} count={panels.length} leaving />;
      })}
    </>
  );
}

export function Panels() {
  const phase = useApp((s) => s.phase);
  const current = useApp((s) => s.current);
  const root = useApp((s) => (s.current != null ? s.answers[s.current]?.root : null));
  const dismissed = useApp((s) => s.dismissed);
  const leaving = useApp((s) => s.leaving);
  const panels = panelsOf(root ?? null);
  const show = phase === 'risen' && current != null;
  return (
    <>
      {show &&
        panels.map((node, i) => {
          const id = `${current}:${i}`;
          return dismissed[id] ? null : <PanelSlot key={id} id={id} node={node} index={i} count={panels.length} leaving={false} />;
        })}
      {leaving.map((a) => (
        <Leaving key={a} answerId={a} />
      ))}
    </>
  );
}
