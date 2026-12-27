/**
 * The sound at the end of an install: a sound of the game when it worked, a monkey cry when it failed.
 */

import type { SuccessSound } from "../../patcherTypes.ts";

/** How loud the sounds are. 1 plays a sound as it is recorded. */
const VOLUME = 0.8;
/** The largest value of a sample of 16 bits. */
const FULL_SCALE = 32768;

/** One syllable of the cry. The times are in seconds, and the frequencies in hertz. */
interface Syllable {
  readonly start: number;
  readonly length: number;
  /** The pitch of the voice at the start, at 60 % of the syllable, and at its end. */
  readonly pitch: readonly [number, number, number];
  /** The two resonances of the mouth. They make the vowel. */
  readonly vowel: readonly [number, number];
}

const LONG_O = [450, 800] as const;
const SHORT_A = [800, 1250] as const;

/** "Oooh ah ah." */
const MONKEY_CRY: readonly Syllable[] = [
  { start: 0, length: 0.7, pitch: [260, 420, 330], vowel: LONG_O },
  { start: 0.8, length: 0.16, pitch: [520, 600, 480], vowel: SHORT_A },
  { start: 1.02, length: 0.2, pitch: [540, 620, 450], vowel: SHORT_A },
];

let context: AudioContext | null = null;

function audio(): AudioContext {
  context ??= new AudioContext();
  return context;
}

/** The sound is null when the main program could not read it in the game. */
export function playSuccessSound(sound: SuccessSound | null): void {
  if (sound !== null && (sound.channels[0]?.length ?? 0) > 0) {
    playIfPossible(() => playSamples(sound));
  }
}

export function playFailureSound(): void {
  playIfPossible(() => {
    const now = audio().currentTime + 0.02;
    MONKEY_CRY.forEach((syllable) => playSyllable({ ...syllable, start: now + syllable.start }));
  });
}

/** A computer may have no sound device. The message of the window says the same thing, so nothing is lost. */
function playIfPossible(play: () => void): void {
  try {
    play();
  } catch {
    // The install itself went on without the sound.
  }
}

function playSamples({ sampleRate, channels }: SuccessSound): void {
  const player = audio();
  const buffer = player.createBuffer(channels.length, channels[0]?.length ?? 0, sampleRate);
  channels.forEach((samples, channel) => buffer.getChannelData(channel).set(Float32Array.from(samples, (sample) => sample / FULL_SCALE)));
  const source = player.createBufferSource();
  source.buffer = buffer;
  source.connect(new GainNode(player, { gain: VOLUME })).connect(player.destination);
  source.start();
}

/** A buzzing voice, shaped by the two resonances of the vowel. */
function playSyllable({ start, length, pitch, vowel }: Syllable): void {
  const player = audio();
  const end = start + length;
  const [first, middle, last] = pitch;
  const voice = new OscillatorNode(player, { type: "sawtooth" });
  voice.frequency.setValueAtTime(first, start);
  voice.frequency.linearRampToValueAtTime(middle, start + length * 0.6);
  voice.frequency.linearRampToValueAtTime(last, end);
  const envelope = new GainNode(player);
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(VOLUME / 2, start + 0.04);
  envelope.gain.setValueAtTime(VOLUME / 2, end - 0.06);
  envelope.gain.linearRampToValueAtTime(0, end);
  for (const frequency of vowel) {
    voice.connect(new BiquadFilterNode(player, { type: "bandpass", frequency, Q: 6 })).connect(envelope);
  }
  envelope.connect(player.destination);
  voice.start(start);
  voice.stop(end);
}
