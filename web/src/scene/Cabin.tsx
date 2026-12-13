// The holiday cabin, drawn like a flat illustration (cel shading + ink outlines): a red-brick
// fireplace with an arched opening, holly garland and bells, patterned stockings, a clock with a
// bow, framed pictures, red and green wingback chairs, a coffee table with cocoa, a log pile, a
// tree in a barrel and a cat asleep in the red chair, in a warm cream room.
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, MeshBasicMaterial, Object3D, PointsMaterial, Shape, SphereGeometry, Sprite, SpriteMaterial, Texture, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as tex from './textures';
import { inkGeometry, inkMaterial, T, toon } from './toon';
import { Poke, Swing } from './interact';
import { Cat } from './Cat';
import { sfx } from '../audio';
import { FIRE_POS, flare } from '../fx';
import { emit } from './Embers';

const CREAM = '#fbe3a6';
const WOOD = '#7b4a2b';
const DARK_WOOD = '#5a3420';
const GOLD = '#e9a93b';
const RED = '#c8362e';
const GREEN = '#2f7d3a';

function useTex<T>(make: () => T) {
  return useMemo(make, []); // eslint-disable-line react-hooks/exhaustive-deps
}

const repeat = (t: Texture, x: number, y: number) => {
  const c = t.clone();
  c.repeat.set(x, y);
  c.needsUpdate = true;
  return c;
};

function Room() {
  const planks = useTex(tex.planks);
  const wall = toon(CREAM);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} material={toon('#ffffff', planks)}>
        <planeGeometry args={[6.4, 6]} />
      </mesh>
      {(
        [
          [[0, 1.4, -3], [0, 0, 0], 6.4],
          [[-3.2, 1.4, 0], [0, Math.PI / 2, 0], 6],
          [[3.2, 1.4, 0], [0, -Math.PI / 2, 0], 6],
          [[0, 1.4, 3], [0, Math.PI, 0], 6.4],
        ] as const
      ).map(([p, r, w], i) => (
        <group key={i} position={p as unknown as [number, number, number]} rotation={r as unknown as [number, number, number]}>
          <mesh material={wall}>
            <planeGeometry args={[w, 2.8]} />
          </mesh>
          {/* baseboard */}
          <T color={WOOD} position={[0, -1.34, 0.02]} ink={0.008}>
            <boxGeometry args={[w, 0.12, 0.04]} />
          </T>
        </group>
      ))}
      <mesh position-y={2.8} rotation-x={Math.PI / 2} material={toon('#f2d391')}>
        <planeGeometry args={[6.4, 6]} />
      </mesh>
    </group>
  );
}

function archShape(halfW: number, springY: number, bottom: number) {
  const s = new Shape();
  s.moveTo(-halfW, bottom);
  s.lineTo(halfW, bottom);
  s.lineTo(halfW, springY);
  s.absarc(0, springY, halfW, 0, Math.PI, false);
  s.lineTo(-halfW, bottom);
  return s;
}

function Fireplace() {
  const brick = useTex(() => tex.brick());
  const light = useTex(() => tex.brick(['#d2634f', '#c95a47', '#d96b55']));
  const { body, trim } = useMemo(() => {
    const outer = new Shape();
    outer.moveTo(-1.15, 0);
    outer.lineTo(1.15, 0);
    outer.lineTo(1.15, 1.45);
    outer.lineTo(-1.15, 1.45);
    outer.lineTo(-1.15, 0);
    outer.holes.push(archShape(0.6, 0.72, 0.13));
    const body = new ExtrudeGeometry(outer, { depth: 0.65, bevelEnabled: false });
    const ring = archShape(0.75, 0.72, 0.13);
    ring.holes.push(archShape(0.6, 0.72, 0.13));
    const trim = new ExtrudeGeometry(ring, { depth: 0.05, bevelEnabled: false });
    return { body, trim };
  }, []);
  const glowOuter = useMemo(() => new MeshBasicMaterial({ color: '#f6a640', toneMapped: false }), []);
  const glowInner = useMemo(() => new MeshBasicMaterial({ color: '#fbd27a', toneMapped: false }), []);
  return (
    <group>
      <T position={[0, 0, -3.0]} map={repeat(brick, 0.85, 0.85)} ink={0.015}>
        <primitive object={body} attach="geometry" />
      </T>
      <T position={[0, 0, -2.35]} map={repeat(light, 0.85, 0.85)} ink={0.012}>
        <primitive object={trim} attach="geometry" />
      </T>
      {/* firebox: dark inside, with a round warm glow like the illustration */}
      <mesh position={[0, 0.7, -2.97]} material={toon('#4a2312')}>
        <planeGeometry args={[1.3, 1.5]} />
      </mesh>
      <mesh position={[0, 0.62, -2.95]} material={glowOuter}>
        <circleGeometry args={[0.5, 40]} />
      </mesh>
      <mesh position={[0, 0.58, -2.94]} material={glowInner}>
        <circleGeometry args={[0.32, 40]} />
      </mesh>
      {/* upper chimney */}
      <T position={[0, 2.2, -2.75]} map={repeat(brick, 1.6, 1.1)} ink={0.015}>
        <boxGeometry args={[1.9, 1.3, 0.5]} />
      </T>
      {/* hearth and mantel */}
      <T position={[0, 0.065, -2.25]} color="#8e2e22" ink={0.012}>
        <boxGeometry args={[2.5, 0.13, 0.85]} />
      </T>
      <T position={[0, 1.51, -2.3]} color={WOOD} ink={0.014}>
        <boxGeometry args={[2.6, 0.12, 0.48]} />
      </T>
    </group>
  );
}

function Garland() {
  const leaves = useRef<InstancedMesh>(null);
  const leafInk = useRef<InstancedMesh>(null);
  const berries = useRef<InstancedMesh>(null);
  const { leafGeo, leafInkGeo, berryGeo, count, berryCount } = useMemo(() => {
    const leafGeo = new SphereGeometry(1, 10, 6).scale(0.07, 0.018, 0.04);
    return { leafGeo, leafInkGeo: inkGeometry(leafGeo, 0.007), berryGeo: new SphereGeometry(0.018, 10, 8), count: 80, berryCount: 34 };
  }, []);
  useMemo(() => {
    queueMicrotask(() => {
      const o = new Object3D();
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const x = -1.3 + t * 2.6;
        const sag = Math.abs(Math.sin(t * Math.PI * 6)) * 0.06;
        o.position.set(x, 1.6 - sag * 0.4, -2.08 + (i % 2) * 0.03);
        o.rotation.set((i % 3) * 0.5 - 0.5, (i * 1.7) % Math.PI, 0.4 + (i % 4) * 0.35);
        o.updateMatrix();
        leaves.current?.setMatrixAt(i, o.matrix);
        leafInk.current?.setMatrixAt(i, o.matrix);
      }
      for (let i = 0; i < berryCount; i++) {
        const x = -1.25 + (i / (berryCount - 1)) * 2.5;
        o.position.set(x + (i % 2) * 0.02, 1.61 + (i % 3) * 0.015, -2.04);
        o.rotation.set(0, 0, 0);
        o.updateMatrix();
        berries.current?.setMatrixAt(i, o.matrix);
      }
      for (const m of [leaves.current, leafInk.current, berries.current]) if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [count, berryCount]);
  return (
    <group>
      <instancedMesh ref={leaves} args={[leafGeo, toon(GREEN), count]} />
      <instancedMesh ref={leafInk} args={[leafInkGeo, inkMaterial, count]} />
      <instancedMesh ref={berries} args={[berryGeo, toon(RED), berryCount]} />
      {/* golden bells */}
      {[-1, 1].map((s) => (
        <Swing key={s} hint="Ring the bells" onPoke={() => sfx.jingle(9)} push={7} position={[s * 0.055, 1.6, -2.02]} rotation-z={s * -0.35}>
          <T color={GOLD} position-y={-0.02} ink={0.008}>
            <cylinderGeometry args={[0.02, 0.06, 0.09, 16]} />
          </T>
          <T color="#b7791f" position-y={-0.075} ink={0.005}>
            <sphereGeometry args={[0.014, 10, 8]} />
          </T>
        </Swing>
      ))}
    </group>
  );
}

function Ornaments() {
  const list = [
    [-1.12, 0.12, '#3c6fb4'],
    [-0.88, 0.2, '#e9b23b'],
    [-0.28, 0.1, GREEN],
    [0.28, 0.16, RED],
    [0.86, 0.12, GREEN],
    [1.12, 0.06, '#e0567a'],
  ] as const;
  return (
    <group>
      {list.map(([x, len, c], i) => (
        <Swing key={x} hint="Flick the ornament" onPoke={() => sfx.tink(i)} position={[x, 1.45, -2.08]}>
          <mesh position-y={-len / 2} material={toon('#5a3420')}>
            <cylinderGeometry args={[0.003, 0.003, len, 4]} />
          </mesh>
          <T color={c} position-y={-len - 0.04} ink={0.007}>
            <sphereGeometry args={[0.045, 16, 12]} />
          </T>
          <T color={GOLD} position-y={-len + 0.005} ink={0.004}>
            <cylinderGeometry args={[0.014, 0.014, 0.018, 10]} />
          </T>
        </Swing>
      ))}
    </group>
  );
}

function stockingShape() {
  const s = new Shape();
  s.moveTo(-0.08, 0);
  s.lineTo(0.08, 0);
  s.lineTo(0.08, -0.2);
  s.lineTo(0.15, -0.24);
  s.quadraticCurveTo(0.22, -0.27, 0.2, -0.33);
  s.quadraticCurveTo(0.17, -0.385, 0.08, -0.375);
  s.lineTo(-0.02, -0.37);
  s.quadraticCurveTo(-0.09, -0.36, -0.08, -0.28);
  s.lineTo(-0.08, 0);
  return s;
}

function Stockings() {
  const geo = useMemo(() => new ExtrudeGeometry(stockingShape(), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 3 }), []);
  const fabrics = useTex(() => (['stars', 'stripes', 'snow'] as const).map((k) => repeat(tex.stocking(k), 4, 4)));
  return (
    <group>
      {[-0.55, 0, 0.55].map((x, i) => (
        <Swing key={x} hint="Jiggle the stocking" onPoke={() => (sfx.boing(), sfx.jingle(3))} push={3.5} nudge={0.8} position={[x, 1.42, -2.06]} rotation-z={(i - 1) * 0.04}>
          <T map={fabrics[i]} ink={0.012}>
            <primitive object={geo} attach="geometry" />
          </T>
          <T color="#fdf3e1" position={[0, -0.02, 0.025]} ink={0.009}>
            <primitive object={new RoundedBoxGeometry(0.2, 0.08, 0.08, 3, 0.03)} attach="geometry" />
          </T>
        </Swing>
      ))}
    </group>
  );
}

function WallArt() {
  const face = useTex(tex.clockFace);
  const pics = useTex(() => ({ mountain: tex.picture('mountain'), deer: tex.picture('deer'), tree: tex.picture('tree'), snowflake: tex.picture('snowflake') }));
  const frames: [keyof typeof pics, number, number, number, number][] = [
    ['mountain', -0.56, 2.48, 0.32, 0.24],
    ['deer', -0.42, 2.05, 0.22, 0.26],
    ['tree', 0.6, 2.46, 0.22, 0.27],
    ['snowflake', 0.44, 2.03, 0.26, 0.23],
  ];
  return (
    <group>
      {frames.map(([k, x, y, w, h]) => (
        <group key={k} position={[x, y, -2.49]}>
          <T color="#8a5532" ink={0.008}>
            <boxGeometry args={[w, h, 0.03]} />
          </T>
          <mesh position-z={0.017} material={toon('#ffffff', pics[k])}>
            <planeGeometry args={[w - 0.05, h - 0.05]} />
          </mesh>
        </group>
      ))}
      {/* clock with a bow; the hands show the real time */}
      <Poke hint="Hear the clock" onPoke={sfx.cuckoo} squash={0.25} position={[0, 2.28, -2.47]}>
        <ClockHands />
        <T color="#c8902f" rotation-x={Math.PI / 2} ink={0.01}>
          <cylinderGeometry args={[0.19, 0.19, 0.05, 40]} />
        </T>
        <mesh position-z={0.027} material={toon('#ffffff', face)}>
          <circleGeometry args={[0.155, 40]} />
        </mesh>
        <group position={[0, -0.24, 0.02]}>
          {[-1, 1].map((s) => (
            <T key={s} color={GOLD} position-x={s * 0.065} rotation-z={s * 0.25} scale={[0.07, 0.045, 0.025]} ink={0.12}>
              <sphereGeometry args={[1, 14, 10]} />
            </T>
          ))}
        </group>
      </Poke>
    </group>
  );
}

function ClockHands() {
  const hour = useRef<Group>(null);
  const minute = useRef<Group>(null);
  const second = useRef<Group>(null);
  useFrame(() => {
    const d = new Date();
    const sec = d.getSeconds() + d.getMilliseconds() / 1000;
    const min = d.getMinutes() + sec / 60;
    const hr = (d.getHours() % 12) + min / 60;
    // the second hand ticks: jumps to each second with a tiny overshoot
    const tickT = Math.min(1, (sec % 1) * 8);
    const tick = Math.floor(sec) + tickT + Math.sin(tickT * Math.PI) * 0.15;
    if (hour.current) hour.current.rotation.z = -(hr / 12) * Math.PI * 2;
    if (minute.current) minute.current.rotation.z = -(min / 60) * Math.PI * 2;
    if (second.current) second.current.rotation.z = -(tick / 60) * Math.PI * 2;
  });
  const hand = (len: number, w: number, color: string, z: number) => (
    <mesh position={[0, len / 2 - 0.012, z]} material={toon(color)}>
      <boxGeometry args={[w, len, 0.004]} />
    </mesh>
  );
  return (
    <group position-z={0.03}>
      <group ref={hour}>{hand(0.085, 0.014, '#2b1a12', 0)}</group>
      <group ref={minute}>{hand(0.125, 0.009, '#2b1a12', 0.003)}</group>
      <group ref={second}>{hand(0.13, 0.003, RED, 0.006)}</group>
      <mesh position-z={0.009} rotation-x={Math.PI / 2} material={toon(GOLD)}>
        <cylinderGeometry args={[0.012, 0.012, 0.006, 16]} />
      </mesh>
    </group>
  );
}

/** A tufted wingback armchair; its front faces local +z. */
function Wingback({ color, dark, throwOver }: { color: string; dark: string; throwOver?: Texture }) {
  const rb = (w: number, h: number, d: number, r = 0.05) => <primitive object={new RoundedBoxGeometry(w, h, d, 3, r)} attach="geometry" />;
  return (
    <group>
      {[
        [-0.3, -0.25],
        [0.3, -0.25],
        [-0.3, 0.25],
        [0.3, 0.25],
      ].map(([x, z]) => (
        <T key={`${x}${z}`} color={DARK_WOOD} position={[x, 0.09, z]} ink={0.006}>
          <cylinderGeometry args={[0.03, 0.02, 0.18, 8]} />
        </T>
      ))}
      <T color={color} position={[0, 0.27, 0.02]}>
        {rb(0.74, 0.18, 0.62)}
      </T>
      <T color={color} position={[0, 0.39, 0.05]}>
        {rb(0.5, 0.08, 0.5, 0.035)}
      </T>
      <T color={color} position={[0, 0.78, -0.25]} rotation-x={-0.08}>
        {rb(0.72, 0.82, 0.16, 0.07)}
      </T>
      {[-1, 1].map((s) => (
        <group key={s}>
          <T color={dark} position={[s * 0.37, 0.88, -0.12]}>
            {rb(0.12, 0.42, 0.3, 0.05)}
          </T>
          <T color={color} position={[s * 0.36, 0.44, 0.0]}>
            {rb(0.14, 0.26, 0.6, 0.05)}
          </T>
          <T color={color} position={[s * 0.38, 0.57, 0.02]} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.07, 0.5, 6, 12]} />
          </T>
          <T color={dark} position={[s * 0.13, 0.9, -0.165]} ink={0.004}>
            <sphereGeometry args={[0.018, 8, 6]} />
          </T>
        </group>
      ))}
      {throwOver ? (
        <group>
          <T map={throwOver} position={[-0.37, 0.66, 0.02]} rotation-z={0.05}>
            {rb(0.22, 0.03, 0.5, 0.012)}
          </T>
          <T map={throwOver} position={[-0.49, 0.46, 0.02]} rotation-z={0.08}>
            {rb(0.03, 0.42, 0.5, 0.012)}
          </T>
        </group>
      ) : null}
    </group>
  );
}

function CoffeeTable() {
  const candy = useTex(tex.candy);
  return (
    <group position={[0, 0, -1.55]}>
      <T color="#8a5532" position-y={0.46} ink={0.012}>
        <cylinderGeometry args={[0.36, 0.36, 0.05, 36]} />
      </T>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        return (
          <T key={i} color={DARK_WOOD} position={[Math.cos(a) * 0.2, 0.22, Math.sin(a) * 0.2]} rotation={[Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15]} ink={0.006}>
            <cylinderGeometry args={[0.022, 0.018, 0.45, 8]} />
          </T>
        );
      })}
      {[
        [-0.16, 0.06, true],
        [0.17, 0.08, false],
      ].map(([x, z, cane]) => (
        <Poke key={String(x)} hint="Sip the cocoa" onPoke={sfx.sip} position={[x as number, 0.48, z as number]}>
          <Steam seed={x as number} />
          <group position-y={0.05}>
          <T color="#f3e6c8" ink={0.007}>
            <cylinderGeometry args={[0.045, 0.04, 0.1, 18]} />
          </T>
          <T color="#f3e6c8" position-x={0.05} ink={0.005}>
            <torusGeometry args={[0.025, 0.008, 8, 14]} />
          </T>
          <mesh position-y={0.048} rotation-x={-Math.PI / 2} material={toon('#6b3a1f')}>
            <circleGeometry args={[0.04, 18]} />
          </mesh>
          {cane ? (
            <group position={[-0.01, 0.06, 0]} rotation-z={0.2}>
              <mesh material={toon('#ffffff', candy)}>
                <cylinderGeometry args={[0.008, 0.008, 0.14, 8]} />
              </mesh>
              <mesh position={[0.022, 0.07, 0]} material={toon('#ffffff', candy)}>
                <torusGeometry args={[0.022, 0.008, 8, 12, Math.PI]} />
              </mesh>
            </group>
          ) : null}
          </group>
        </Poke>
      ))}
      <T color={RED} position={[0.0, 0.5, -0.14]} rotation-y={0.2} ink={0.006}>
        <boxGeometry args={[0.17, 0.035, 0.12]} />
      </T>
      <T color="#2f6f78" position={[0.0, 0.535, -0.14]} rotation-y={0.05} ink={0.006}>
        <boxGeometry args={[0.15, 0.03, 0.1]} />
      </T>
    </group>
  );
}

/** Two curly wisps rising from a mug, forever. */
function Steam({ seed }: { seed: number }) {
  const map = useTex(tex.steam);
  const mats = useMemo(() => [0, 1].map(() => new SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 })), [map]);
  const refs = useRef<(Sprite | null)[]>([]);
  useFrame(({ clock }) => {
    refs.current.forEach((r, i) => {
      if (!r) return;
      const p = (clock.elapsedTime * 0.32 + i * 0.5 + seed) % 1;
      r.position.set(Math.sin(p * 5 + i * 2) * 0.012, 0.15 + p * 0.16, 0);
      r.scale.set((i ? -1 : 1) * (0.035 + p * 0.02), 0.1 + p * 0.05, 1);
      mats[i].opacity = Math.sin(p * Math.PI) * 0.85;
    });
  });
  return (
    <group>
      {mats.map((m, i) => (
        <sprite key={i} ref={(r) => void (refs.current[i] = r)} material={m} />
      ))}
    </group>
  );
}

/** Wrapped presents under the tree; poke one and it hops and jingles. */
function Presents() {
  const list: [number, number, number, number, string, string, number][] = [
    // x, z, w, h, paper, ribbon, yaw
    [2.32, -2.22, 0.22, 0.17, RED, GOLD, 0.3],
    [2.62, -1.98, 0.18, 0.24, GREEN, '#fdf3e1', -0.2],
    [2.92, -2.12, 0.22, 0.14, '#3c6fb4', RED, 0.6],
  ];
  return (
    <group>
      {list.map(([x, z, w, h, paper, ribbon, yaw], i) => (
        <Poke key={i} hint="Shake the present" onPoke={() => (sfx.jingle(5), sfx.boing())} squash={0.6} position={[x, 0, z]} rotation-y={yaw}>
          <T color={paper} position-y={h / 2} ink={0.01}>
            <primitive object={new RoundedBoxGeometry(w, h, w, 2, 0.015)} attach="geometry" />
          </T>
          <mesh position-y={h / 2} material={toon(ribbon)}>
            <boxGeometry args={[w + 0.006, h + 0.006, 0.035]} />
          </mesh>
          <mesh position-y={h / 2} material={toon(ribbon)}>
            <boxGeometry args={[0.035, h + 0.006, w + 0.006]} />
          </mesh>
          {[-1, 1].map((s) => (
            <T key={s} color={ribbon} position={[s * 0.035, h + 0.02, 0]} rotation-z={s * 0.5} scale={[0.045, 0.028, 0.02]} ink={0.15}>
              <sphereGeometry args={[1, 12, 8]} />
            </T>
          ))}
        </Poke>
      ))}
    </group>
  );
}

/** Dust motes drifting slowly in the warm light. */
function Motes() {
  const N = 70;
  const { geo, seeds } = useMemo(() => {
    const geo = new BufferGeometry();
    const seeds = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) seeds[i] = Math.random();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3));
    return { geo, seeds };
  }, []);
  const mat = useMemo(() => new PointsMaterial({ color: '#fff3c4', size: 0.014, transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const a = geo.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < N; i++) {
      const sx = seeds[i * 3], sy = seeds[i * 3 + 1], sz = seeds[i * 3 + 2];
      a.setXYZ(i, (sx - 0.5) * 4 + Math.sin(t * 0.13 + sy * 20) * 0.25, 0.3 + ((sy * 2.2 + t * 0.03 * (0.5 + sz)) % 2.2), -2.3 + sz * 2.2 + Math.cos(t * 0.1 + sx * 20) * 0.2);
    }
    a.needsUpdate = true;
  });
  return <points geometry={geo} material={mat} />;
}

function LogPile() {
  const end = useTex(tex.logEnd);
  const mats = useMemo(() => [toon(WOOD), toon('#ffffff', end), toon('#ffffff', end)], [end]);
  const geo = useMemo(() => new CylinderGeometry(0.085, 0.085, 0.5, 14), []);
  const logs: [number, number][] = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) logs.push([(i - (2 - row) / 2) * 0.18, 0.085 + row * 0.155]);
  return (
    <Poke
      hint="Toss a log on the fire"
      onPoke={() => {
        flare(0.9);
        sfx.flare();
        emit(FIRE_POS, 40, { spread: 0.4, speed: 0.9, lifetime: 1.5 });
      }}
      squash={0.3}
      position={[-2.65, 0, -2.45]}
      rotation-y={0.35}
    >
      {logs.map(([x, y], i) => (
        <T key={i} material={mats} position={[x, y, (i % 2) * 0.04]} rotation-x={Math.PI / 2} ink={0.01}>
          <primitive object={geo} attach="geometry" />
        </T>
      ))}
    </Poke>
  );
}

function starShape(r: number) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  }
  s.closePath();
  return s;
}

function Tree() {
  const staves = useTex(tex.staves);
  const lights = useRef<Group>(null);
  const tiers = [
    [0.58, 0.7, 0.78],
    [0.46, 0.6, 1.17],
    [0.33, 0.5, 1.52],
  ];
  const balls = useMemo(() => {
    const out: { p: Vector3; c: string }[] = [];
    const colors = [RED, GOLD, '#3c6fb4', '#e0567a', '#fdf3e1'];
    let k = 0;
    for (const [r, h, y] of tiers)
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + y * 3;
        const t = 0.75;
        out.push({ p: new Vector3(Math.cos(a) * r * t, y - h / 2 + h * (1 - t) + 0.02, Math.sin(a) * r * t), c: colors[k++ % colors.length] });
      }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const bulbs = useMemo(() => {
    const out: Vector3[] = [];
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = 0.45 + t * 1.3;
      const r = 0.58 * (1 - t * 0.85) + 0.02;
      const a = t * Math.PI * 7;
      out.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    return out;
  }, []);
  const bulbMats = useMemo(() => ['#ffd36b', '#ff9a4a', '#fff0b0'].map((c) => new MeshBasicMaterial({ color: c, toneMapped: false })), []);
  const starRef = useRef<Group>(null);
  const party = useRef({ until: -1, spin: 0 });
  const clock = useThree((s) => s.clock);
  useFrame((_, dt) => {
    const t = clock.elapsedTime;
    const on = t < party.current.until;
    lights.current?.children.forEach((c, i) => {
      // calm twinkle; after a poke, a fast chase running up the spiral
      c.visible = on ? Math.sin(t * 14 - i * 0.9) > 0 : Math.sin(t * 2 + i * 1.3) > -0.6;
    });
    const p = party.current;
    p.spin = Math.max(0, p.spin - dt * 1.4);
    if (starRef.current) {
      starRef.current.rotation.y = (1 - p.spin * p.spin) * Math.PI * 2 * (p.spin > 0 ? 1 : 0);
      starRef.current.position.y = 1.86 + Math.sin(t * 1.5) * 0.01 + Math.sin(p.spin * Math.PI) * 0.06;
    }
  });
  const poke = () => {
    party.current.until = clock.elapsedTime + 4;
    party.current.spin = 1;
    sfx.sparkle();
  };
  const star = useMemo(() => new ExtrudeGeometry(starShape(0.11), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 }), []);
  return (
    <Poke hint="Light up the tree" onPoke={poke} squash={0.15} hover={0.02} position={[2.6, 0, -2.45]}>
      <T map={staves} position-y={0.19} ink={0.012}>
        <cylinderGeometry args={[0.3, 0.26, 0.38, 24]} />
      </T>
      {[0.08, 0.3].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={toon('#8a8f96')}>
          <torusGeometry args={[0.29 - (0.3 - y) * 0.1, 0.012, 6, 28]} />
        </mesh>
      ))}
      <T color={WOOD} position-y={0.43} ink={0.006}>
        <cylinderGeometry args={[0.05, 0.06, 0.12, 8]} />
      </T>
      {tiers.map(([r, h, y]) => (
        <T key={y} color={GREEN} position-y={y} ink={0.014}>
          <coneGeometry args={[r, h, 20]} />
        </T>
      ))}
      {balls.map((b, i) => (
        <T key={i} color={b.c} position={b.p} ink={0.005}>
          <sphereGeometry args={[0.035, 12, 10]} />
        </T>
      ))}
      <group ref={lights}>
        {bulbs.map((p, i) => (
          <mesh key={i} position={p} material={bulbMats[i % 3]}>
            <sphereGeometry args={[0.014, 8, 6]} />
          </mesh>
        ))}
      </group>
      <group ref={starRef} position-y={1.86}>
        <T color="#f5b731" emissive="#f5b731" emissiveIntensity={0.5} position-z={-0.015} ink={0.008}>
          <primitive object={star} attach="geometry" />
        </T>
      </group>
    </Poke>
  );
}

export function Cabin() {
  const rug = useTex(tex.rug);
  const knit = useTex(tex.knit);
  return (
    <group>
      <Room />
      <Fireplace />
      <Garland />
      <Ornaments />
      <Stockings />
      <WallArt />
      <mesh position={[0, 0.006, -0.95]} rotation-x={-Math.PI / 2} material={toon('#ffffff', rug)}>
        <circleGeometry args={[1.25, 48]} />
      </mesh>
      <Poke hint="Fluff the cushions" onPoke={sfx.thump} squash={0.18} hover={0.015} position={[-1.8, 0, -2.05]} rotation-y={0.55}>
        <Wingback color="#a3272b" dark="#86201f" />
        <Cat position={[-0.06, 0.425, 0.08]} rotationY={-0.75} scale={0.86} />
      </Poke>
      <Poke hint="Fluff the cushions" onPoke={sfx.thump} squash={0.18} hover={0.015} position={[1.8, 0, -2.05]} rotation-y={-0.55}>
        <Wingback color="#2f6b3a" dark="#24552e" throwOver={knit} />
      </Poke>
      <CoffeeTable />
      <LogPile />
      <Tree />
      <Presents />
      <Motes />
      <hemisphereLight args={['#fff2d6', '#d9a066', 1.3]} />
      <directionalLight position={[1.5, 3.5, 2.5]} intensity={1.5} color="#fff4e0" />
    </group>
  );
}

