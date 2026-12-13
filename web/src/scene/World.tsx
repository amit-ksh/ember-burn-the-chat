// Everything inside the canvas. The same scene serves VR headsets, desktops and phones.
import { Suspense, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { IfInSessionMode, PointerEvents, XROrigin, useXR } from '@react-three/xr';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { Color, Fog, PerspectiveCamera, Vector3 } from 'three';
import { Cabin } from './Cabin';
import { Fire } from './Fire';
import { Embers } from './Embers';
import { Scroll } from './Scroll';
import { Panels, HEAD } from './Panels';
import { Board } from './Board';
import { panelWorldPos } from '../fx';
import { useApp } from '../store';

/** Desktop/phone camera: seated in the armchair, with a gentle look-around that follows the pointer. */
function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const session = useXR((s) => s.session);
  const look = useMemo(() => ({ x: 0, y: 0 }), []);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      look.x = (e.clientX / window.innerWidth - 0.5) * 2;
      look.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [look]);
  useEffect(() => {
    camera.fov = size.width < size.height ? 80 : 56;
    camera.updateProjectionMatrix();
  }, [camera, size]);
  const target = useMemo(() => new Vector3(), []);
  useFrame((_, dt) => {
    if (session) return; // the headset owns the camera
    camera.position.lerp(HEAD, 1 - Math.exp(-4 * dt));
    target.set(look.x * 0.35, 1.12 - look.y * 0.18, -2);
    const k = 1 - Math.exp(-2.5 * dt);
    const cur = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position);
    cur.lerp(target, k);
    camera.lookAt(cur);
  });
  return null;
}

function Effects() {
  const session = useXR((s) => s.session);
  if (session) return null; // post-processing doesn't run inside WebXR
  return (
    <EffectComposer multisampling={4}>
      <Bloom luminanceThreshold={0.97} luminanceSmoothing={0.1} intensity={0.35} mipmapBlur />
      <Vignette offset={0.35} darkness={0.35} />
    </EffectComposer>
  );
}

export function World() {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __ember: unknown }).__ember = { scene, camera, panelWorldPos, useApp };
  }, [scene, camera]);
  useEffect(() => {
    scene.background = new Color('#fde6a0');
    scene.fog = new Fog('#fde6a0', 7, 18);
  }, [scene]);
  return (
    <>
      <PointerEvents />
      <XROrigin position={[0, 0, 0.35]} />
      <CameraRig />
      <Suspense fallback={null}>
        <Cabin />
        <Fire />
        <Embers />
        <Scroll />
        <Panels />
        <IfInSessionMode allow="immersive-vr">
          <Board />
        </IfInSessionMode>
      </Suspense>
      <Effects />
    </>
  );
}
