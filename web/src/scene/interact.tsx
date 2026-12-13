// Micro-interactions for props in the room: hover shows a hint and a pointer, a click squashes
// and springs back (Poke) or swings on a pivot (Swing). Works with mouse, touch and VR rays.
import { useRef, type ReactNode } from 'react';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import type { Group } from 'three';
import { hints } from '../fx';

export interface Spring {
  a: number;
  v: number;
}

/** Damped spring toward 0, stable at any frame rate. */
export function stepSpring(s: Spring, dt: number, stiffness: number, damping: number) {
  let left = Math.min(dt, 0.1);
  while (left > 0) {
    const h = Math.min(left, 1 / 120);
    s.v += (-stiffness * s.a - damping * s.v) * h;
    s.a += s.v * h;
    left -= h;
  }
}

type GroupProps = Omit<ThreeElements['group'], 'children' | 'scale' | 'onClick'>;

function hoverHandlers(hint: string, over: { current: boolean }, onHover?: () => void) {
  return {
    onPointerEnter: () => {
      over.current = true;
      hints.set(hint);
      document.body.style.cursor = 'pointer';
      onHover?.();
    },
    onPointerLeave: () => {
      over.current = false;
      hints.set(null);
      document.body.style.cursor = '';
    },
  };
}

/** Grows a little on hover; on click squashes like jelly and calls onPoke. Scales about its origin, so put the origin at the base. */
export function Poke({ children, hint, onPoke, hover = 0.04, squash = 0.5, ...props }: GroupProps & { children: ReactNode; hint: string; onPoke?: () => void; hover?: number; squash?: number }) {
  const g = useRef<Group>(null);
  const over = useRef(false);
  const st = useRef({ h: 0, s: { a: 0, v: 0 } });
  useFrame((_, dt) => {
    const o = g.current;
    if (!o) return;
    const t = st.current;
    t.h += ((over.current ? 1 : 0) - t.h) * (1 - Math.exp(-14 * dt));
    stepSpring(t.s, dt, 260, 9);
    const k = 1 + t.h * hover;
    o.scale.set(k - t.s.a * squash * 0.5, k + t.s.a * squash, k - t.s.a * squash * 0.5);
  });
  return (
    <group
      ref={g}
      {...props}
      {...hoverHandlers(hint, over)}
      onClick={(e) => {
        e.stopPropagation();
        st.current.s.v -= 3.2;
        onPoke?.();
      }}
    >
      {children}
    </group>
  );
}

/** Hangs from its origin and swings around z: a nudge on hover, a real push on click. */
export function Swing({ children, hint, onPoke, push = 5, nudge = 1.6, ...props }: GroupProps & { children: ReactNode; hint: string; onPoke?: () => void; push?: number; nudge?: number }) {
  const g = useRef<Group>(null);
  const over = useRef(false);
  const s = useRef<Spring>({ a: 0, v: 0 });
  const base = useRef<number | null>(null);
  useFrame((_, dt) => {
    const o = g.current;
    if (!o) return;
    if (base.current == null) base.current = o.rotation.z;
    stepSpring(s.current, dt, 30, 1.6);
    o.rotation.z = base.current + s.current.a;
  });
  const dir = () => (Math.random() < 0.5 ? -1 : 1);
  return (
    <group
      ref={g}
      {...props}
      {...hoverHandlers(hint, over, () => (s.current.v += nudge * dir()))}
      onClick={(e) => {
        e.stopPropagation();
        s.current.v += push * (s.current.v >= 0 ? 1 : -1);
        onPoke?.();
      }}
    >
      {children}
    </group>
  );
}
