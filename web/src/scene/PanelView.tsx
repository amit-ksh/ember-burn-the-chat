// Our OpenUI renderer for 3D: maps each ElementNode from the streaming parser to uikit
// components (real meshes, so they show inside immersive VR). Parchment, wood and ember colors.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Container, Text } from '@react-three/uikit';
import { signal, type Signal } from '@preact/signals-core';
import { merriweather } from '@pmndrs/msdfonts/merriweather';
import { libreBaskerville } from '@pmndrs/msdfonts/libreBaskerville';
import { Vector3 } from 'three';
import type { ElementNode } from '@openuidev/react-lang';
import { isNode } from '../genui/parse';
import { useApp } from '../store';
import { emit } from './Embers';
import { flare } from '../fx';
import { sfx } from '../audio';

/** world meters per uikit pixel: a 360px panel is 0.58 m wide */
export const PANEL_PX = 0.0016;
export const fontFamilies = { merriweather, baskerville: libreBaskerville };
export const INK = '#2b1a12';
const MUTED = '#7a5638';
export const EMBER = '#c8362e';
const WOOD = '#2b1a12';
const GREEN = '#2f7d3a';
const LINE = '#e3cc9a';

const KEEP = new Set([...'ÖÜÄäöüß°']);
const SWAP: Record<string, string> = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', '×': 'x', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', '•': '-', '→': '->', '½': '1/2', '¼': '1/4', '¾': '3/4' };
/** The MSDF fonts hold ASCII plus a few glyphs: map typographic characters, strip accents, drop the rest. */
export const glyphSafe = (s: string) =>
  [...s]
    .map((ch) => {
      if (ch.charCodeAt(0) < 127 || KEEP.has(ch)) return ch;
      if (SWAP[ch]) return SWAP[ch];
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return base.length === 1 && base.charCodeAt(0) < 127 ? base : '';
    })
    .join('');
const str = (v: unknown, fallback = '') => glyphSafe(typeof v === 'string' ? v : typeof v === 'number' ? String(v) : fallback);
const strs = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean) : []);
const sparkAt = (e: ThreeEvent<MouseEvent> | { point?: Vector3 }, n = 10) => {
  const p = (e as { point?: Vector3 }).point;
  if (p) emit(p, n, { spread: 0.03, speed: 0.35, lifetime: 0.9, size: 0.6 });
};

function TextBlock({ content }: { content: string }) {
  return (
    <Text fontSize={14} lineHeight={1.5} color={INK} fontWeight="light">
      {content}
    </Text>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <Container flexDirection="column" gap={2}>
      <Text fontSize={11} color={MUTED} fontWeight="medium" letterSpacing={1}>
        {label.toUpperCase()}
      </Text>
      <Container flexDirection="row" alignItems="flex-end" gap={6}>
        <Text fontFamily="baskerville" fontWeight="bold" fontSize={36} color={EMBER}>
          {value}
        </Text>
        {unit ? (
          <Text fontSize={14} color={MUTED} marginBottom={6}>
            {unit}
          </Text>
        ) : null}
      </Container>
    </Container>
  );
}

function Checklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<Record<number, boolean>>({});
  return (
    <Container flexDirection="column" gap={4}>
      {items.map((item, i) => (
        <Container
          key={i}
          flexDirection="row"
          alignItems="center"
          gap={10}
          paddingY={4}
          paddingX={6}
          borderRadius={6}
          hover={{ backgroundColor: '#fbe7b5' }}
          cursor="pointer"
          onClick={(e) => {
            setDone((d) => ({ ...d, [i]: !d[i] }));
            if (!done[i]) {
              sparkAt(e as unknown as ThreeEvent<MouseEvent>, 14);
              sfx.tick();
            } else sfx.click();
          }}
        >
          <Container width={16} height={16} flexShrink={0} borderRadius={4} borderWidth={2} borderColor={WOOD} backgroundColor={done[i] ? GREEN : '#fffaf0'} />
          <Text fontSize={13} color={done[i] ? '#b09474' : INK} flexShrink={1}>
            {item}
          </Text>
        </Container>
      ))}
    </Container>
  );
}

function Table({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <Container flexDirection="column" borderRadius={8} borderWidth={2} borderColor={INK} overflow="hidden">
      <Container flexDirection="row" backgroundColor="#f3c969" paddingY={6} paddingX={6} gap={6}>
        {columns.map((c, i) => (
          <Text key={i} flexGrow={1} flexBasis={0} fontSize={11} fontWeight="bold" color={INK}>
            {c}
          </Text>
        ))}
      </Container>
      {rows.map((r, ri) => (
        <Container key={ri} flexDirection="row" paddingY={6} paddingX={6} gap={6} backgroundColor={ri % 2 ? '#fbeccb' : '#fff8e6'}>
          {columns.map((_, ci) => (
            <Text key={ci} flexGrow={1} flexBasis={0} fontSize={11} color={ci === 0 ? INK : '#5a3d26'} fontWeight={ci === 0 ? 'medium' : 'light'}>
              {r[ci] ?? ''}
            </Text>
          ))}
        </Container>
      ))}
    </Container>
  );
}

function Bar({ pct, delay }: { pct: number; delay: number }) {
  const width = useMemo(() => signal<`${number}%`>('0%'), []);
  const t = useRef(-delay);
  useFrame((_, dt) => {
    if (t.current >= 1) return;
    t.current = Math.min(1, t.current + dt / 0.9);
    const e = Math.max(0, t.current);
    width.value = `${Number((pct * (1 - Math.pow(1 - e, 3))).toFixed(1))}%`;
  });
  return (
    <Container flexGrow={1} height={16} backgroundColor="#fbe7b5" borderRadius={8} borderWidth={2} borderColor={INK}>
      <Container width={width} height={12} backgroundColor={EMBER} borderRadius={6} />
    </Container>
  );
}

function BarChart({ labels, values, unit }: { labels: string[]; values: number[]; unit: string }) {
  const n = Math.min(labels.length, values.length);
  const max = Math.max(1e-9, ...values.slice(0, n).map((v) => Math.abs(v)));
  return (
    <Container flexDirection="column" gap={7}>
      {Array.from({ length: n }, (_, i) => (
        <Container key={i} flexDirection="row" alignItems="center" gap={8}>
          <Text width={84} flexShrink={0} fontSize={11} color={INK}>
            {labels[i]}
          </Text>
          <Bar pct={(Math.abs(values[i]) / max) * 100} delay={i * 0.12} />
          <Text width={64} flexShrink={0} fontSize={11} color={MUTED} textAlign="right">
            {`${values[i].toLocaleString()}${unit ? ` ${unit}` : ''}`}
          </Text>
        </Container>
      ))}
    </Container>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Timer({ label, seconds }: { label: string; seconds: number }) {
  const total = Math.max(5, Math.min(3600, Math.round(seconds) || 60));
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(false);
  useEffect(() => setLeft(total), [total]);
  useEffect(() => {
    if (!running) return;
    const end = Date.now() + left * 1000;
    const iv = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        setRunning(false);
        sfx.bell();
        flare(1.2);
      }
    }, 250);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  return (
    <Container flexDirection="row" alignItems="center" gap={12} paddingX={10} paddingY={8} borderRadius={10} backgroundColor="#fbe3a6" borderWidth={2} borderColor={INK}>
      <Container flexDirection="column" flexGrow={1}>
        <Text fontSize={11} color={MUTED} fontWeight="medium">
          {label.toUpperCase()}
        </Text>
        <Text fontFamily="baskerville" fontWeight="bold" fontSize={28} color={left === 0 ? EMBER : INK}>
          {fmt(left)}
        </Text>
      </Container>
      <Pill
        label={running ? 'Pause' : left === 0 ? 'Again' : 'Start'}
        onClick={() => {
          sfx.click();
          if (left === 0) setLeft(total);
          setRunning((r) => !r || left === 0);
        }}
      />
    </Container>
  );
}

function Pill({ label, onClick, ghost }: { label: string; onClick: (e: ThreeEvent<MouseEvent>) => void; ghost?: boolean }) {
  return (
    <Container
      paddingX={14}
      paddingY={8}
      borderRadius={18}
      backgroundColor={ghost ? 'transparent' : EMBER}
      borderWidth={2}
      borderColor={INK}
      hover={{ backgroundColor: ghost ? '#fbe7b5' : '#e0533f' }}
      cursor="pointer"
      onClick={(e) => onClick(e as unknown as ThreeEvent<MouseEvent>)}
      flexShrink={0}
    >
      <Text fontSize={12} color={ghost ? INK : '#fff6df'} fontWeight="bold">
        {label}
      </Text>
    </Container>
  );
}

function FollowUp({ label, followUp }: { label: string; followUp: string }) {
  const ask = useApp((s) => s.ask);
  return (
    <Pill
      label={label}
      onClick={(e) => {
        sparkAt(e, 16);
        sfx.click();
        void ask(followUp || label, { viaScroll: false });
      }}
    />
  );
}

function Child({ node }: { node: ElementNode }) {
  const p = node.props;
  switch (node.typeName) {
    case 'Text':
      return str(p.content) ? <TextBlock content={str(p.content)} /> : null;
    case 'Stat':
      return <Stat label={str(p.label)} value={str(p.value, '…')} unit={str(p.unit)} />;
    case 'Checklist':
      return <Checklist items={strs(p.items)} />;
    case 'Table': {
      const columns = strs(p.columns);
      const rows = (Array.isArray(p.rows) ? p.rows : []).map((r) => strs(r));
      return columns.length ? <Table columns={columns} rows={rows} /> : null;
    }
    case 'BarChart': {
      const values = (Array.isArray(p.values) ? p.values : []).map((v) => Number(v)).filter((v) => Number.isFinite(v));
      return <BarChart labels={strs(p.labels)} values={values} unit={str(p.unit)} />;
    }
    case 'Timer':
      return <Timer label={str(p.label, 'Timer')} seconds={Number(p.seconds) || 60} />;
    case 'Button':
      return str(p.label) ? <FollowUp label={str(p.label)} followUp={str(p.followUp)} /> : null;
    default:
      return null;
  }
}

/** One Panel node as a parchment card. Buttons are grouped into a wrapping row at the bottom. */
export function PanelView({ node, opacity, onToss }: { node: ElementNode; opacity: Signal<number>; onToss: () => void }) {
  const children = (Array.isArray(node.props.children) ? node.props.children : []).filter(isNode);
  const blocks = children.filter((c) => c.typeName !== 'Button');
  const buttons = children.filter((c) => c.typeName === 'Button');
  return (
    <Container
      width={360}
      pixelSize={PANEL_PX}
      anchorY="top"
      flexDirection="column"
      padding={18}
      gap={12}
      backgroundColor="#fff6df"
      borderColor={INK}
      borderWidth={5}
      borderRadius={16}
      fontFamilies={fontFamilies}
      fontFamily="merriweather"
      color={INK}
      opacity={opacity}
    >
      <Container flexDirection="row" alignItems="center" justifyContent="space-between" gap={8}>
        <Text fontFamily="baskerville" fontWeight="bold" fontSize={21} color={INK} flexShrink={1}>
          {str(node.props.title, '…')}
        </Text>
        <Container paddingX={8} paddingY={3} borderRadius={10} borderWidth={1.5} borderColor={INK} hover={{ backgroundColor: '#fbe7b5' }} cursor="pointer" onClick={() => onToss()} flexShrink={0}>
          <Text fontSize={10} color={MUTED}>
            toss
          </Text>
        </Container>
      </Container>
      <Container height={3} backgroundColor={EMBER} borderRadius={2} width={56} />
      {blocks.map((c, i) => (
        <Child key={`${c.typeName}-${i}`} node={c} />
      ))}
      {buttons.length ? (
        <Container flexDirection="row" flexWrap="wrap" gap={8}>
          {buttons.map((c, i) => (
            <Child key={`b-${i}`} node={c} />
          ))}
        </Container>
      ) : null}
    </Container>
  );
}
