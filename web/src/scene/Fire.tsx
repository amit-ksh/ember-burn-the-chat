// A cartoon fire like the illustration: layered flat flame tongues (orange, amber, pale yellow)
// with ink edges, each swaying and flickering on its own, plus toon logs and a warm light.
// fx.flare (something thrown in) makes the flames leap.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, MeshBasicMaterial, PointLight, Shape, ShapeGeometry } from 'three';
import { FIRE_POS, fx } from '../fx';
import * as tex from './textures';
import { INK_COLOR, T, toon } from './toon';

export const NOISE_GLSL = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}`;

/** A flame tongue: round bottom, S-curved sides, pointed tip leaning slightly. */
function tongue(w: number, h: number, lean = 0.08) {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-w * 1.15, 0, -w * 1.05, h * 0.45, -w * 0.35, h * 0.68);
  s.bezierCurveTo(-w * 0.05, h * 0.8, lean * h * 0.5, h * 0.88, lean * h, h);
  s.bezierCurveTo(w * 0.45, h * 0.82, w * 0.9, h * 0.62, w * 0.95, h * 0.4);
  s.bezierCurveTo(w * 1.05, h * 0.12, w * 0.7, 0, 0, 0);
  return new ShapeGeometry(s, 24);
}

const mats = {
  ink: new MeshBasicMaterial({ color: INK_COLOR, toneMapped: false }),
  red: new MeshBasicMaterial({ color: '#e4572e', toneMapped: false }),
  orange: new MeshBasicMaterial({ color: '#f7931e', toneMapped: false }),
  amber: new MeshBasicMaterial({ color: '#ffc13b', toneMapped: false }),
  pale: new MeshBasicMaterial({ color: '#fff1a8', toneMapped: false }),
};

interface Lick {
  x: number;
  z: number;
  w: number;
  h: number;
  lean: number;
  mat: keyof typeof mats;
  speed: number;
  phase: number;
}

const LICKS: Lick[] = [
  { x: -0.2, z: -0.06, w: 0.11, h: 0.42, lean: -0.25, mat: 'red', speed: 5.1, phase: 0 },
  { x: 0.21, z: -0.06, w: 0.1, h: 0.4, lean: 0.3, mat: 'red', speed: 4.7, phase: 1.3 },
  { x: 0, z: -0.04, w: 0.26, h: 0.78, lean: 0.06, mat: 'orange', speed: 3.6, phase: 0.6 },
  { x: -0.11, z: -0.02, w: 0.12, h: 0.5, lean: -0.15, mat: 'orange', speed: 5.6, phase: 2.1 },
  { x: 0.12, z: -0.02, w: 0.12, h: 0.48, lean: 0.18, mat: 'orange', speed: 5.2, phase: 0.9 },
  { x: 0.01, z: 0.0, w: 0.17, h: 0.5, lean: -0.05, mat: 'amber', speed: 4.3, phase: 1.7 },
  { x: 0.0, z: 0.02, w: 0.09, h: 0.28, lean: 0.1, mat: 'pale', speed: 6.1, phase: 0.4 },
];

function FlameLick({ l }: { l: Lick }) {
  const g = useRef<Group>(null);
  const { geo, inkGeo } = useMemo(() => {
    const geo = tongue(l.w, l.h, l.lean);
    const inkGeo = tongue(l.w + 0.018, l.h + 0.03, l.lean);
    inkGeo.translate(0, -0.012, 0);
    return { geo, inkGeo };
  }, [l]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * l.speed + l.phase;
    if (!g.current) return;
    const grow = 1 + fx.flare * 0.45;
    g.current.scale.set(1 + Math.sin(t * 1.3) * 0.06, (1 + Math.sin(t) * 0.12 + Math.sin(t * 2.7) * 0.05) * grow, 1);
    g.current.rotation.z = Math.sin(t * 0.8) * 0.07;
  });
  return (
    <group ref={g} position={[l.x, 0.05, l.z]}>
      <mesh geometry={inkGeo} material={mats.ink} position-z={-0.004} />
      <mesh geometry={geo} material={mats[l.mat]} />
    </group>
  );
}

export function Fire() {
  const light = useRef<PointLight>(null);
  const end = useMemo(() => tex.logEnd(), []);
  const logMats = useMemo(() => [toon('#6b3d22'), toon('#ffffff', end), toon('#ffffff', end)], [end]);
  useFrame(({ clock }, dt) => {
    fx.flare = Math.max(0, fx.flare - dt * 0.55);
    const t = clock.elapsedTime;
    const flicker = Math.sin(t * 7.3) * 0.12 + Math.sin(t * 13.1) * 0.07 + Math.sin(t * 2.1) * 0.1;
    if (light.current) light.current.intensity = 2.2 + flicker * 1.2 + fx.flare * 5;
  });
  return (
    <group position={[FIRE_POS.x, 0.13, FIRE_POS.z + 0.08]}>
      {LICKS.map((l, i) => (
        <FlameLick key={i} l={l} />
      ))}
      {/* logs: one across the front, two crossed behind */}
      <T material={logMats} position={[-0.1, 0.1, -0.08]} rotation={[0, 0.35, Math.PI / 2]} ink={0.012}>
        <cylinderGeometry args={[0.06, 0.06, 0.5, 14]} />
      </T>
      <T material={logMats} position={[0.1, 0.1, -0.08]} rotation={[0, -0.35, Math.PI / 2]} ink={0.012}>
        <cylinderGeometry args={[0.06, 0.06, 0.5, 14]} />
      </T>
      <T material={logMats} position={[0, 0.06, 0.08]} rotation={[0, 0, Math.PI / 2]} ink={0.012}>
        <cylinderGeometry args={[0.07, 0.07, 0.72, 14]} />
      </T>
      <pointLight ref={light} position={[0, 0.5, 0.6]} color="#ff9a4a" intensity={2.2} distance={5} decay={2} />
    </group>
  );
}
