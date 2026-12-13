// A ginger tabby asleep in the red armchair: breathes, flicks its tail, twitches an ear and lets out
// z's. Pet it and it wakes up, looks at you, meows (then purrs) and floats a few hearts.
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Euler, Group, MeshBasicMaterial, Quaternion, SphereGeometry, Sprite, SpriteMaterial, Vector3 } from 'three';
import * as tex from './textures';
import { INK_COLOR, T, toon } from './toon';
import { Poke } from './interact';
import { sfx } from '../audio';

const FUR = '#e8913f';
const CREAM = '#fbe7c6';
const PINK = '#f08a8a';
const HEAD = new Vector3(0.2, 0.11, 0.06);
const ink = new MeshBasicMaterial({ color: INK_COLOR });

function sprites(map: ReturnType<typeof tex.heart>, n: number) {
  return Array.from({ length: n }, () => new SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
}

export function Cat(props: { position?: [number, number, number]; rotationY?: number; scale?: number }) {
  const tabby = useMemo(() => tex.tabby(), []);
  const bodyGeo = useMemo(() => new SphereGeometry(1, 28, 18).rotateZ(Math.PI / 2), []);
  const zMats = useMemo(() => sprites(tex.letter('z'), 3), []);
  const heartMats = useMemo(() => sprites(tex.heart(), 5), []);
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const aim = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const shut = useRef<Group>(null);
  const open = useRef<Group>(null);
  const earL = useRef<Group>(null);
  const earR = useRef<Group>(null);
  const zs = useRef<(Sprite | null)[]>([]);
  const hearts = useRef<(Sprite | null)[]>([]);
  const st = useRef({ awake: 0, wakeUntil: 0, heartT: -99, twitch: 0, nextTwitch: 3 });
  const camera = useThree((s) => s.camera);
  const clock = useThree((s) => s.clock);
  const sleepQ = useMemo(() => new Quaternion().setFromEuler(new Euler(0.22, Math.PI / 2, 0.12, 'YXZ')), []);
  const camPos = useMemo(() => new Vector3(), []);

  useFrame((_, dt) => {
    const t = clock.elapsedTime;
    const s = st.current;
    const want = t < s.wakeUntil ? 1 : 0;
    s.awake += (want - s.awake) * (1 - Math.exp(-(want ? 7 : 1.8) * dt));
    const breathe = Math.sin(t * 1.6);
    if (body.current) body.current.scale.y = 1 + breathe * 0.04 * (1 - s.awake * 0.6);
    if (head.current && aim.current) {
      head.current.position.set(HEAD.x - s.awake * 0.02, HEAD.y + s.awake * 0.07 + breathe * 0.004, HEAD.z);
      aim.current.position.copy(head.current.position);
      camera.getWorldPosition(camPos);
      aim.current.lookAt(camPos);
      head.current.quaternion.copy(sleepQ).slerp(aim.current.quaternion, s.awake * 0.85);
    }
    // eyes: open when awake, with a blink every few seconds
    const blink = (t % 3.1) < 0.12;
    if (open.current) open.current.visible = s.awake > 0.5 && !blink;
    if (shut.current) shut.current.visible = !(s.awake > 0.5 && !blink);
    if (tail.current) tail.current.rotation.y = Math.sin(t * (0.9 + s.awake * 5)) * (0.06 + s.awake * 0.18);
    // ears: an occasional sleepy twitch, perked up when awake
    if (t > s.nextTwitch) {
      s.twitch = 1;
      s.nextTwitch = t + 2.5 + Math.random() * 5;
    }
    s.twitch = Math.max(0, s.twitch - dt * 5);
    const flick = Math.sin(s.twitch * Math.PI * 3) * s.twitch * 0.35;
    if (earL.current) earL.current.rotation.z = 0.3 - s.awake * 0.12 + flick;
    if (earR.current) earR.current.rotation.z = -0.3 + s.awake * 0.12;
    // z's drift up while asleep
    zs.current.forEach((z, i) => {
      if (!z) return;
      const p = (t * 0.42 + i / 3) % 1;
      z.position.set(HEAD.x + 0.05 + p * 0.1 + Math.sin(p * 6 + i) * 0.015, HEAD.y + 0.1 + p * 0.28, HEAD.z - 0.02);
      z.scale.setScalar(0.035 + p * 0.045);
      zMats[i].opacity = Math.sin(p * Math.PI) * (1 - s.awake);
    });
    // hearts after a pet
    hearts.current.forEach((h, i) => {
      if (!h) return;
      const a = (t - s.heartT - i * 0.16) / 1.5;
      const on = a > 0 && a < 1;
      h.visible = on;
      if (!on) return;
      h.position.set(HEAD.x + Math.sin(i * 2.4) * 0.09, HEAD.y + 0.14 + a * 0.32, HEAD.z + Math.cos(i * 2.4) * 0.06);
      h.scale.setScalar(0.055 + Math.sin(Math.min(1, a * 4) * Math.PI * 0.5) * 0.04);
      heartMats[i].opacity = 1 - a * a;
    });
  });

  const pet = () => {
    const t = clock.elapsedTime;
    const s = st.current;
    if (s.awake > 0.4) sfx.purr();
    else sfx.meow();
    s.wakeUntil = t + 5;
    s.heartT = t;
  };

  return (
    <Poke hint="Pet the cat" onPoke={pet} squash={0.3} position={props.position} rotation-y={props.rotationY ?? 0}>
      <group scale={props.scale ?? 1}>
      {/* curled body with tabby rings */}
      <group ref={body}>
        <T map={tabby} position-y={0.1} scale={[0.22, 0.13, 0.16]} ink={0.055}>
          <primitive object={bodyGeo} attach="geometry" />
        </T>
      </group>
      {/* front paws under the chin */}
      {[0.015, 0.1].map((z) => (
        <T key={z} color={CREAM} position={[0.27, 0.022, z]} scale={[1.5, 0.75, 1]} ink={0.004}>
          <sphereGeometry args={[0.026, 12, 10]} />
        </T>
      ))}
      {/* tail wrapped around the front, with a darker tip */}
      <group ref={tail} position={[-0.05, 0.04, 0.1]}>
        <group rotation={[Math.PI / 2, 0, 0.4]}>
          <T color={FUR} ink={0.006}>
            <torusGeometry args={[0.17, 0.026, 8, 22, Math.PI * 0.9]} />
          </T>
          <T color="#c66d25" position={[0.17 * Math.cos(Math.PI * 0.9), 0.17 * Math.sin(Math.PI * 0.9), 0]} ink={0.005}>
            <sphereGeometry args={[0.03, 12, 10]} />
          </T>
        </group>
      </group>
      <group ref={aim} />
      {/* head: built facing +z, turned by the frame loop */}
      <group ref={head} position={HEAD}>
        <T color={FUR} scale={[1, 0.86, 0.92]} ink={0.009}>
          <sphereGeometry args={[0.085, 22, 16]} />
        </T>
        {[-1, 1].map((s) => (
          <group key={s} ref={s < 0 ? earL : earR} position={[s * 0.046, 0.05, -0.008]} rotation-z={-s * 0.3}>
            <T color={FUR} position-y={0.022} rotation-y={Math.PI / 4} ink={0.005}>
              <coneGeometry args={[0.03, 0.055, 4]} />
            </T>
            <mesh position={[0, 0.018, 0.014]} material={toon(PINK)}>
              <coneGeometry args={[0.014, 0.034, 3]} />
            </mesh>
          </group>
        ))}
        {[-1, 1].map((s) => (
          <T key={s} color={CREAM} position={[s * 0.017, -0.026, 0.064]} ink={0.004}>
            <sphereGeometry args={[0.023, 12, 10]} />
          </T>
        ))}
        <mesh position={[0, -0.011, 0.083]} scale={[1.3, 0.9, 1]} material={toon(PINK)}>
          <sphereGeometry args={[0.009, 10, 8]} />
        </mesh>
        <group ref={shut}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.033, 0.014, 0.071]} rotation={[0, s * 0.42, Math.PI]} material={ink}>
              <torusGeometry args={[0.013, 0.0035, 6, 12, Math.PI]} />
            </mesh>
          ))}
        </group>
        <group ref={open} visible={false}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.033, 0.012, 0.07]} rotation-y={s * 0.42}>
              <mesh scale={[1, 1.3, 0.5]} material={ink}>
                <sphereGeometry args={[0.014, 12, 10]} />
              </mesh>
              <mesh position={[0.004, 0.007, 0.007]} material={toon('#ffffff')}>
                <sphereGeometry args={[0.0045, 8, 6]} />
              </mesh>
            </group>
          ))}
        </group>
        {[-1, 1].flatMap((s) =>
          [-0.14, 0, 0.14].map((tilt) => (
            <mesh key={`${s}${tilt}`} position={[s * 0.05, -0.024 + tilt * 0.05, 0.062]} rotation={[0, -s * 0.35, Math.PI / 2 + s * tilt]} material={ink}>
              <cylinderGeometry args={[0.0011, 0.0011, 0.075, 4]} />
            </mesh>
          )),
        )}
      </group>
      {zMats.map((m, i) => (
        <sprite key={`z${i}`} ref={(r) => void (zs.current[i] = r)} material={m} />
      ))}
      {heartMats.map((m, i) => (
        <sprite key={`h${i}`} ref={(r) => void (hearts.current[i] = r)} material={m} visible={false} />
      ))}
      </group>
    </Poke>
  );
}
