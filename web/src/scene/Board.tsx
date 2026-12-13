// In VR there is no keyboard: a small wooden board by the left armrest holds the preset
// questions, a Speak button (where the browser supports speech) and Toss / Burn all.
import { useEffect, useState } from 'react';
import { Container, Text } from '@react-three/uikit';
import { loadChips, type Chip } from '../api';
import { useApp } from '../store';
import { listen, voiceSupported } from '../voice';
import { fontFamilies, glyphSafe, INK } from './PanelView';
import { sfx } from '../audio';

function Btn({ label, onClick, accent }: { label: string; onClick: () => void; accent?: boolean }) {
  return (
    <Container
      paddingX={12}
      paddingY={8}
      borderRadius={14}
      backgroundColor={accent ? '#c8362e' : '#fff6df'}
      borderWidth={2}
      borderColor="#2b1a12"
      hover={{ backgroundColor: accent ? '#e0533f' : '#fbe7b5' }}
      cursor="pointer"
      onClick={() => {
        sfx.click();
        onClick();
      }}
    >
      <Text fontSize={12} color={accent ? '#fff4de' : INK} fontWeight="medium">
        {glyphSafe(label)}
      </Text>
    </Container>
  );
}

export function Board() {
  const [chips, setChips] = useState<Chip[]>([]);
  const [heard, setHeard] = useState('');
  const ask = useApp((s) => s.ask);
  const phase = useApp((s) => s.phase);
  const throwScroll = useApp((s) => s.throwScroll);
  const burnAll = useApp((s) => s.burnAll);
  useEffect(() => void loadChips().then(setChips), []);

  return (
    <group position={[-0.5, 0.92, -0.05]} rotation={[-0.7, 0.75, 0.45]}>
      <Container width={300} pixelSize={0.0012} flexDirection="column" gap={8} padding={14} backgroundColor="#fbe3a6" borderRadius={16} borderWidth={4} borderColor="#2b1a12" fontFamilies={fontFamilies} fontFamily="merriweather">
        <Text fontFamily="baskerville" fontWeight="bold" fontSize={16} color="#c8362e">
          Ask the fire
        </Text>
        <Container flexDirection="row" flexWrap="wrap" gap={6}>
          {chips.map((c) => (
            <Btn key={c.q} label={c.q} onClick={() => void ask(c.q)} />
          ))}
        </Container>
        <Container flexDirection="row" flexWrap="wrap" gap={6}>
          {voiceSupported ? (
            <Btn
              accent
              label={heard ? `“${heard.slice(0, 28)}”` : 'Speak'}
              onClick={() =>
                void listen(setHeard).then((q) => {
                  setHeard('');
                  if (q) void ask(q);
                })
              }
            />
          ) : null}
          {phase === 'scroll' ? <Btn accent label="Toss into the fire" onClick={throwScroll} /> : null}
          {phase === 'risen' ? <Btn label="Burn it all" onClick={burnAll} /> : null}
        </Container>
      </Container>
    </group>
  );
}
