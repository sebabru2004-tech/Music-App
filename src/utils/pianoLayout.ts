import { isBlackKey } from '../types/music';

export interface KeyRect {
  midi: number;
  isBlack: boolean;
  xNorm: number; // 0..1 normalized X position
  widthNorm: number; // 0..1 normalized width
}

/**
 * Computes exact normalized horizontal positions [0..1] for any MIDI key range
 * so the Falling Bars (Waterfall Canvas) and Piano Keyboard SVG align 100% pixel-accurately.
 */
export function computePianoKeyLayout(minMidi = 36, maxMidi = 84): {
  keys: KeyRect[];
  byMidi: Map<number, KeyRect>;
  whiteKeyCount: number;
} {
  let whiteCount = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (!isBlackKey(m)) whiteCount++;
  }
  const whiteW = 1 / Math.max(1, whiteCount);
  const blackW = whiteW * 0.62;

  const keys: KeyRect[] = [];
  const byMidi = new Map<number, KeyRect>();

  let whiteIndex = 0;
  for (let m = minMidi; m <= maxMidi; m++) {
    const black = isBlackKey(m);
    if (!black) {
      const rect: KeyRect = {
        midi: m,
        isBlack: false,
        xNorm: whiteIndex * whiteW,
        widthNorm: whiteW,
      };
      keys.push(rect);
      byMidi.set(m, rect);
      whiteIndex++;
    } else {
      // Position black key centered slightly offset on boundary between previous and next white key
      const pitchClass = ((m % 12) + 12) % 12;
      let shift = -0.5;
      if (pitchClass === 1 || pitchClass === 6) shift = -0.56; // C#, F#
      if (pitchClass === 3 || pitchClass === 10) shift = -0.44; // D#, A#
      const rect: KeyRect = {
        midi: m,
        isBlack: true,
        xNorm: Math.max(0, whiteIndex * whiteW + shift * blackW),
        widthNorm: blackW,
      };
      keys.push(rect);
      byMidi.set(m, rect);
    }
  }

  return { keys, byMidi, whiteKeyCount: whiteCount };
}
