// One pooled particle system for every ember in the room: the fire's idle sparks, the burst when
// the scroll burns, and the trails that fly up to form each panel.
import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from 'three';
import { FIRE_POS, fx } from '../fx';

const N = 700;
const pos = new Float32Array(N * 3);
const vel = new Float32Array(N * 3);
const tgt = new Float32Array(N * 3);
const hasTgt = new Uint8Array(N);
const life = new Float32Array(N); // remaining 0..1
const rate = new Float32Array(N); // life lost per second
const size = new Float32Array(N);
let cursor = 0;

export interface EmitOptions {
  target?: Vector3;
  spread?: number;
  speed?: number;
  lifetime?: number;
  size?: number;
}

/** Spawn embers at origin. With a target they swirl toward it; otherwise they float up. */
export function emit(origin: Vector3, count: number, o: EmitOptions = {}) {
  const spread = o.spread ?? 0.15;
  const speed = o.speed ?? 0.6;
  for (let k = 0; k < count; k++) {
    const i = cursor;
    cursor = (cursor + 1) % N;
    pos[i * 3] = origin.x + (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = origin.y + (Math.random() - 0.5) * spread;
    pos[i * 3 + 2] = origin.z + (Math.random() - 0.5) * spread;
    vel[i * 3] = (Math.random() - 0.5) * speed;
    vel[i * 3 + 1] = Math.random() * speed + speed * 0.4;
    vel[i * 3 + 2] = (Math.random() - 0.5) * speed;
    if (o.target) {
      hasTgt[i] = 1;
      tgt[i * 3] = o.target.x + (Math.random() - 0.5) * 0.4;
      tgt[i * 3 + 1] = o.target.y - Math.random() * 0.35;
      tgt[i * 3 + 2] = o.target.z + (Math.random() - 0.5) * 0.05;
    } else hasTgt[i] = 0;
    life[i] = 1;
    rate[i] = 1 / ((o.lifetime ?? 1.6) * (0.6 + Math.random() * 0.8));
    size[i] = (o.size ?? 1) * (0.5 + Math.random() * 0.9);
  }
}

const vert = /* glsl */ `
attribute float aLife;
attribute float aSize;
varying float vLife;
void main() {
  vLife = aLife;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * 36.0 * (aLife > 0.0 ? 1.0 : 0.0) / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const frag = /* glsl */ `
varying float vLife;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d) * clamp(vLife * 1.6, 0.0, 1.0);
  vec3 col = mix(vec3(0.9, 0.15, 0.02), vec3(1.0, 0.8, 0.35), vLife);
  gl_FragColor = vec4(col * 2.0, a);
}`;

const tmp = new Vector3();

export function Embers() {
  const { geo, mat } = useMemo(() => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aLife', new BufferAttribute(life, 1));
    geo.setAttribute('aSize', new BufferAttribute(size, 1));
    const mat = new ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: AdditiveBlending });
    return { geo, mat };
  }, []);

  let idleAcc = 0;
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    // idle sparks from the fire, more when it flares
    idleAcc += dt * (7 + fx.flare * 50);
    while (idleAcc > 1) {
      idleAcc -= 1;
      tmp.set(FIRE_POS.x, FIRE_POS.y - 0.1, FIRE_POS.z);
      emit(tmp, 1, { spread: 0.45, speed: 0.35, lifetime: 1.8, size: 0.7 });
    }
    const t = clock.elapsedTime;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      const j = i * 3;
      if (hasTgt[i]) {
        // steer toward the target with damping: a soft swirl, not a straight line
        vel[j] += ((tgt[j] - pos[j]) * 6 - vel[j] * 2.2) * dt;
        vel[j + 1] += ((tgt[j + 1] - pos[j + 1]) * 6 - vel[j + 1] * 2.2) * dt;
        vel[j + 2] += ((tgt[j + 2] - pos[j + 2]) * 6 - vel[j + 2] * 2.2) * dt;
      } else {
        vel[j + 1] += 0.35 * dt; // warm air rises
        vel[j] *= 1 - 0.6 * dt;
        vel[j + 2] *= 1 - 0.6 * dt;
      }
      vel[j] += Math.sin(t * 3 + i) * 0.25 * dt;
      vel[j + 2] += Math.cos(t * 2.3 + i * 1.7) * 0.25 * dt;
      pos[j] += vel[j] * dt;
      pos[j + 1] += vel[j + 1] * dt;
      pos[j + 2] += vel[j + 2] * dt;
      life[i] = Math.max(0, life[i] - rate[i] * dt);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aLife.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
