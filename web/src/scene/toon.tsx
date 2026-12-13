// Illustration look: cel shading (3 flat light bands) and thick dark "ink" outlines made with the
// inverted-hull trick (a slightly bigger back-face copy of each mesh, drawn in ink).
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackSide, BufferGeometry, DataTexture, Material, Mesh, MeshBasicMaterial, MeshToonMaterial, NearestFilter, RedFormat, Texture, Vector3 } from 'three';
import type { ThreeElements } from '@react-three/fiber';

export const INK_COLOR = '#2b1a12';

const gradient = (() => {
  const t = new DataTexture(new Uint8Array([90, 170, 255]), 3, 1, RedFormat);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const cache = new Map<string, MeshToonMaterial>();
/** A shared cel-shaded material for a color (and optional texture). */
export function toon(color: string, map?: Texture, emissive?: string, emissiveIntensity = 0.6) {
  const key = `${color}|${map?.uuid ?? ''}|${emissive ?? ''}|${emissiveIntensity}`;
  let m = cache.get(key);
  if (!m) {
    m = new MeshToonMaterial({ color, gradientMap: gradient, emissive: emissive ?? '#000000', emissiveIntensity: emissive ? emissiveIntensity : 0, ...(map ? { map } : {}) });
    cache.set(key, m);
  }
  return m;
}

export const inkMaterial = new MeshBasicMaterial({ color: INK_COLOR, side: BackSide });

/** Outline copy of a geometry: scaled about its bounding-box center so the ink is ~`ink` meters thick. */
export function inkGeometry(geo: BufferGeometry, ink: number) {
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const size = box.getSize(new Vector3());
  const c = box.getCenter(new Vector3());
  const g = geo.clone();
  g.translate(-c.x, -c.y, -c.z);
  g.scale(size.x > 1e-4 ? 1 + (2 * ink) / size.x : 1, size.y > 1e-4 ? 1 + (2 * ink) / size.y : 1, size.z > 1e-4 ? 1 + (2 * ink) / size.z : 1);
  g.translate(c.x, c.y, c.z);
  return g;
}

type MeshProps = Omit<ThreeElements['mesh'], 'material' | 'children'>;

/** A cel-shaded mesh with an ink outline. Put the geometry element as the child. */
export function T({ children, color = '#ffffff', map, material, ink = 0.012, emissive, emissiveIntensity, ...props }: MeshProps & { children: ReactNode; color?: string; map?: Texture; material?: Material | Material[]; ink?: number; emissive?: string; emissiveIntensity?: number }) {
  const ref = useRef<Mesh>(null);
  const [outline, setOutline] = useState<BufferGeometry | null>(null);
  useLayoutEffect(() => {
    if (ref.current && ink > 0) setOutline(inkGeometry(ref.current.geometry, ink));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ink]);
  const mat = useMemo(() => material ?? toon(color, map, emissive, emissiveIntensity), [material, color, map, emissive, emissiveIntensity]);
  return (
    <group {...(props as ThreeElements['group'])}>
      <mesh ref={ref} material={mat}>
        {children}
      </mesh>
      {outline ? <mesh geometry={outline} material={inkMaterial} /> : null}
    </group>
  );
}
