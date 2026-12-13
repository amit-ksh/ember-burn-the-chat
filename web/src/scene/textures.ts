// Procedural canvas textures in a flat illustration style: no downloads, tiny bundle.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const INK = '#2b1a12';

function make(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

let seed = 3;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** Cartoon brick with dark mortar lines. */
export const brick = (base = ['#b23a2c', '#a9342a', '#ba4232', '#a33027']) =>
  make(
    512,
    512,
    (g) => {
      g.fillStyle = INK;
      g.fillRect(0, 0, 512, 512);
      const bh = 512 / 10;
      for (let r = 0; r < 10; r++) {
        const off = r % 2 ? -64 : 0;
        for (let x = off; x < 512; x += 128) {
          g.fillStyle = base[Math.floor(rnd() * base.length)];
          g.fillRect(x + 3, r * bh + 3, 122, bh - 6);
          g.fillStyle = 'rgba(255,255,255,0.10)';
          g.fillRect(x + 8, r * bh + 7, 70, 5);
        }
      }
    },
    [1, 1],
  );

/** Warm wooden floor planks. */
export const planks = () =>
  make(
    512,
    512,
    (g) => {
      const tones = ['#c98a55', '#bf7f4c', '#d29462', '#c4844f'];
      for (let i = 0; i < 4; i++) {
        g.fillStyle = tones[i];
        g.fillRect(i * 128, 0, 128, 512);
        g.strokeStyle = 'rgba(90,45,20,0.25)';
        g.lineWidth = 3;
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          const x = i * 128 + 25 + k * 35;
          g.moveTo(x, 0);
          g.bezierCurveTo(x + 8, 170, x - 8, 340, x, 512);
          g.stroke();
        }
        g.fillStyle = INK;
        g.fillRect(i * 128, 0, 4, 512);
        g.fillRect(i * 128, 150 + i * 90, 128, 4);
      }
    },
    [3, 3],
  );

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function flake(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    g.beginPath();
    g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.stroke();
  }
}

/** Stocking fabrics: 'stars' | 'stripes' | 'snow'. UVs follow the stocking shape (0..1). */
export const stocking = (kind: 'stars' | 'stripes' | 'snow') =>
  make(256, 256, (g) => {
    g.fillStyle = kind === 'stripes' ? '#fdf3e1' : '#c8362e';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fdf3e1';
    g.strokeStyle = '#fdf3e1';
    if (kind === 'stars') for (let y = 20; y < 256; y += 52) for (let x = (y / 52) % 2 ? 46 : 20; x < 256; x += 56) star(g, x, y, 13);
    if (kind === 'stripes') {
      g.fillStyle = '#c8362e';
      for (let x = 0; x < 256; x += 36) g.fillRect(x, 0, 18, 256);
    }
    if (kind === 'snow') {
      g.lineWidth = 3;
      for (let y = 22; y < 256; y += 50) for (let x = (y / 50) % 2 ? 44 : 18; x < 256; x += 54) flake(g, x, y, 12);
    }
  });

export const clockFace = () =>
  make(256, 256, (g) => {
    g.fillStyle = '#fbf0d8';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = INK;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      g.lineWidth = i % 3 ? 4 : 8;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
      g.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
      g.stroke();
    }
  });

/** A big outlined letter (the sleeping cat's z's). */
export const letter = (ch: string) =>
  make(128, 128, (g) => {
    g.font = 'bold 92px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 14;
    g.strokeStyle = INK;
    g.strokeText(ch, 64, 66);
    g.fillStyle = '#fff6df';
    g.fillText(ch, 64, 66);
  });

/** A cartoon heart with an ink edge. */
export const heart = () =>
  make(128, 128, (g) => {
    g.beginPath();
    g.moveTo(64, 110);
    g.bezierCurveTo(8, 72, 12, 18, 44, 20);
    g.bezierCurveTo(56, 21, 62, 30, 64, 40);
    g.bezierCurveTo(66, 30, 72, 21, 84, 20);
    g.bezierCurveTo(116, 18, 120, 72, 64, 110);
    g.fillStyle = '#e4572e';
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath();
    g.ellipse(42, 42, 9, 6, -0.6, 0, Math.PI * 2);
    g.fill();
  });

/** A curly wisp of steam. */
export const steam = () =>
  make(64, 192, (g) => {
    const path = () => {
      g.beginPath();
      g.moveTo(32, 180);
      g.bezierCurveTo(8, 140, 56, 110, 32, 75);
      g.bezierCurveTo(14, 48, 44, 30, 34, 12);
    };
    g.lineWidth = 15;
    g.strokeStyle = 'rgba(43,26,18,0.28)';
    path();
    g.stroke();
    g.lineWidth = 9;
    g.strokeStyle = '#ffffff';
    path();
    g.stroke();
  });

/** Ginger tabby fur: wavy darker bands (wrapped as rings around the body). */
export const tabby = () =>
  make(128, 256, (g) => {
    g.fillStyle = '#e8913f';
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#c66d25';
    for (let i = 0; i < 9; i++) {
      const y = 30 + i * 24;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 128; x += 8) g.lineTo(x, y + Math.sin(x * 0.1 + i) * 3);
      for (let x = 128; x >= 0; x -= 8) g.lineTo(x, y + 8 + Math.sin(x * 0.12 + i * 2) * 3);
      g.closePath();
      g.fill();
    }
  });

/** Framed pictures for the chimney: 'mountain' | 'deer' | 'tree' | 'snowflake'. */
export const picture = (kind: 'mountain' | 'deer' | 'tree' | 'snowflake') =>
  make(256, 220, (g) => {
    g.lineWidth = 6;
    g.strokeStyle = INK;
    if (kind === 'mountain') {
      g.fillStyle = '#a9d8e8';
      g.fillRect(0, 0, 256, 220);
      g.fillStyle = '#5c9a4a';
      g.beginPath();
      g.moveTo(0, 220);
      g.lineTo(80, 90);
      g.lineTo(140, 160);
      g.lineTo(190, 110);
      g.lineTo(256, 190);
      g.lineTo(256, 220);
      g.fill();
      g.stroke();
    } else if (kind === 'deer') {
      g.fillStyle = '#f6e6c4';
      g.fillRect(0, 0, 256, 220);
      g.fillStyle = '#a5683a';
      g.beginPath();
      g.ellipse(128, 130, 48, 58, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.lineWidth = 8;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(128 + s * 30, 80);
        g.lineTo(128 + s * 55, 30);
        g.moveTo(128 + s * 45, 52);
        g.lineTo(128 + s * 75, 50);
        g.stroke();
      }
      g.fillStyle = INK;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(128 + s * 18, 120, 6, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#c8362e';
      g.beginPath();
      g.arc(128, 165, 12, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 'tree') {
      g.fillStyle = '#f6e6c4';
      g.fillRect(0, 0, 256, 220);
      g.fillStyle = '#2f7d3a';
      for (const [y, w] of [
        [40, 50],
        [90, 75],
        [140, 100],
      ]) {
        g.beginPath();
        g.moveTo(128, y - 20);
        g.lineTo(128 - w, y + 45);
        g.lineTo(128 + w, y + 45);
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.fillStyle = '#7b4a2b';
      g.fillRect(116, 185, 24, 30);
    } else {
      g.fillStyle = '#5aa6c8';
      g.fillRect(0, 0, 256, 220);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 9;
      flake(g, 128, 110, 70);
    }
  });

/** Chunky cream knit with cable stripes. */
export const knit = () =>
  make(
    256,
    256,
    (g) => {
      g.fillStyle = '#f3e3c3';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = '#d9c39b';
      g.lineWidth = 5;
      for (let x = 16; x < 256; x += 32)
        for (let y = 0; y < 256; y += 20) {
          g.beginPath();
          g.moveTo(x - 8, y);
          g.lineTo(x, y + 10);
          g.lineTo(x + 8, y);
          g.stroke();
        }
    },
    [2, 2],
  );

/** Log end grain: tan with growth rings. */
export const logEnd = () =>
  make(128, 128, (g) => {
    g.fillStyle = '#e2b77c';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#b07a43';
    g.lineWidth = 4;
    for (let r = 14; r < 64; r += 13) {
      g.beginPath();
      g.arc(64, 64, r, 0, Math.PI * 2);
      g.stroke();
    }
  });

/** Red and white diagonal stripes for the candy cane. */
export const candy = () =>
  make(
    128,
    128,
    (g) => {
      g.fillStyle = '#fdf3e1';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#c8362e';
      for (let i = -128; i < 256; i += 40) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 20, 0);
        g.lineTo(i + 148, 128);
        g.lineTo(i + 128, 128);
        g.fill();
      }
    },
    [1, 4],
  );

/** Barrel staves. */
export const staves = () =>
  make(
    256,
    128,
    (g) => {
      g.fillStyle = '#a66a3c';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = INK;
      for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 3, 128);
    },
    [2, 1],
  );

/** Round braided rug in reds, creams and greens. */
export const rug = () =>
  make(512, 512, (g) => {
    const colors = ['#b5382d', '#f1dfb8', '#2f7d3a', '#d9673a', '#f1dfb8', '#8f2a22'];
    for (let i = 0; i < 16; i++) {
      g.fillStyle = colors[i % colors.length];
      g.beginPath();
      g.arc(256, 256, 256 - i * 15, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(256, 256, 252, 0, Math.PI * 2);
    g.stroke();
  });

/** Small round glow sprite. */
export const glow = () =>
  make(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,230,170,1)');
    grad.addColorStop(0.3, 'rgba(255,180,90,0.5)');
    grad.addColorStop(1, 'rgba(255,140,50,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
