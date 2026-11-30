/** Original compact loop compositions (step-sequenced, 16 steps per bar). */
export interface TrackDef {
  bpm: number;
  swing: number;
  minor: boolean;
  pad: boolean;
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  /** MIDI root per bar */
  progression: number[];
  /** 'x' = hit; k kick, s snare, h closed hat, o open hat */
  drums: Record<string, string>;
  /** semitone offsets from bar root or null (16 steps) */
  bass: (number | null)[];
  /** 32 steps (two bars alternate) */
  lead: (number | null)[];
}

const _ = null;

export const MUSIC_TRACKS: Record<string, TrackDef> = {
  track_menu: {
    bpm: 96, swing: 0.12, minor: true, pad: true, bassWave: 'triangle', leadWave: 'square',
    progression: [57, 53, 55, 52],
    drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx', o: '..............x.' },
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, _, 10, _, 7, _],
    lead: [12, _, _, 15, _, _, 12, _, 10, _, 7, _, _, _, _, _, 12, _, _, 15, _, 17, _, 15, 12, _, _, _, 10, _, _, _],
  },
  track_rooftops: {
    bpm: 132, swing: 0.06, minor: true, pad: true, bassWave: 'sawtooth', leadWave: 'square',
    progression: [50, 50, 53, 48],
    drums: { k: 'x.....x..x......', s: '....x.......x..x', h: 'x.xxx.x.x.xxx.x.', o: '......x.......x.' },
    bass: [0, _, 0, _, _, 12, _, 0, _, _, 10, _, 7, _, 5, _],
    lead: [7, _, 10, _, 12, _, _, 10, _, 7, _, _, 5, _, 7, _, 12, _, 15, _, 12, _, 10, _, 7, _, _, _, _, _, _, _],
  },
  track_park: {
    bpm: 90, swing: 0.18, minor: false, pad: true, bassWave: 'triangle', leadWave: 'triangle',
    progression: [55, 52, 48, 50],
    drums: { k: 'x......x..x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '' },
    bass: [0, _, _, _, 7, _, _, 0, _, _, 4, _, _, _, 7, _],
    lead: [4, _, 7, _, 11, _, 12, _, _, _, 11, _, 7, _, _, _, 4, _, 7, _, 12, _, 14, _, _, _, 12, _, _, _, _, _],
  },
  track_downtown: {
    bpm: 110, swing: 0.1, minor: true, pad: false, bassWave: 'square', leadWave: 'sawtooth',
    progression: [52, 52, 55, 50],
    drums: { k: 'x...x...x..xx...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', o: '' },
    bass: [0, 0, _, 0, _, 3, _, 0, 0, _, 7, _, 5, _, 3, _],
    lead: [_, _, 12, _, _, 10, _, 12, _, _, 15, _, 12, _, _, _, _, _, 12, _, _, 10, _, 7, _, _, 5, _, 7, _, _, _],
  },
  track_industrial: {
    bpm: 124, swing: 0, minor: true, pad: false, bassWave: 'sawtooth', leadWave: 'square',
    progression: [45, 45, 48, 43],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', o: '' },
    bass: [0, _, 12, _, 0, _, 12, _, 0, _, 10, _, 0, _, 7, _],
    lead: [_, _, _, _, 12, _, 11, _, 12, _, _, _, 7, _, _, _, _, _, _, _, 15, _, 14, _, 12, _, _, _, 10, _, _, _],
  },
  track_dnb: {
    bpm: 172, swing: 0, minor: true, pad: true, bassWave: 'sawtooth', leadWave: 'square',
    progression: [50, 46, 48, 45],
    drums: { k: 'x.........x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', o: '' },
    bass: [0, _, _, _, _, _, 0, _, _, _, 12, _, _, _, 7, _],
    lead: [12, _, _, _, 10, _, _, _, 7, _, _, _, 10, _, _, _, 12, _, 15, _, _, _, 12, _, 10, _, _, _, 7, _, _, _],
  },
  track_rock: {
    bpm: 140, swing: 0, minor: false, pad: false, bassWave: 'square', leadWave: 'square',
    progression: [52, 57, 55, 50],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '' },
    bass: [0, _, 0, _, 0, _, 0, _, 0, _, 0, _, 7, _, 5, _],
    lead: [0, _, _, 4, _, _, 7, _, _, 4, _, _, 7, _, 9, _, 12, _, _, 11, _, _, 9, _, 7, _, _, _, 4, _, _, _],
  },
  track_night: {
    bpm: 118, swing: 0.14, minor: true, pad: true, bassWave: 'triangle', leadWave: 'triangle',
    progression: [49, 54, 52, 47],
    drums: { k: 'x.....x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '......x.........' },
    bass: [0, _, _, 0, _, _, 7, _, _, _, 3, _, 5, _, _, _],
    lead: [15, _, _, _, 14, _, 12, _, _, _, 10, _, _, _, _, _, 15, _, 17, _, 19, _, 17, _, 15, _, _, _, 12, _, _, _],
  },
};
