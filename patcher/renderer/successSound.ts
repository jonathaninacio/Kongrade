/**
 * The sounds of an install: when it has succeeded, the game's own sound, read from the user's
 * game by the main process (`SuccessSound`; none when it could not be read); when it has failed, a monkey cry of our
 * own, "oooh ah ah", made here from a few tones (no sound file).
 */

import type { SuccessSound } from "../patcherTypes.ts";

/** How loud the sound is played (1: as it is). */
const VOLUME = 0.8;

let context: AudioContext | null = null;

function audio(): AudioContext {
  context ??= new AudioContext();
  return context;
}

/** Plays the game's sound after a successful install (nothing when it could not be read). Never throws. */
export function playSuccessSound(sound: SuccessSound | null): void {
  try {
    if (sound !== null && sound.channels.length > 0 && (sound.channels[0]?.length ?? 0) > 0) {
      playSamples(sound);
    }
  } catch {
    // No sound device, or the sound could not be played: the install has succeeded all the same.
  }
}

/** Plays the monkey cry after a failed install. Never throws: a sound is not worth an error. */
export function playFailureSound(): void {
  try {
    playMonkeyCry();
  } catch {
    // No sound device: the message says what went wrong all the same.
  }
}

function playSamples(sound: SuccessSound): void {
  const player = audio();
  const length = sound.channels[0]?.length ?? 0;
  const buffer = player.createBuffer(sound.channels.length, length, sound.sampleRate);
  sound.channels.forEach((samples, channel) => {
    const out = buffer.getChannelData(channel);
    for (let index = 0; index < length; index++) {
      out[index] = (samples[index] ?? 0) / 32768;
    }
  });
  const source = player.createBufferSource();
  source.buffer = buffer;
  const gain = player.createGain();
  gain.gain.value = VOLUME;
  source.connect(gain).connect(player.destination);
  source.start();
}

/**
 * "Oooh" (a long "o", its pitch rising then falling), then "ah ah" (two short, higher "a"): a buzzing voice (a sawtooth)
 * shaped into each vowel by two resonances (formants: about 450 and 800 Hz for "o", 800 and 1250 Hz for "a").
 */
function playMonkeyCry(): void {
  const player = audio();
  const start = player.currentTime + 0.02;
  const syllable = (at: number, length: number, pitch: [number, number, number], formants: [number, number]): void => {
    const voice = player.createOscillator();
    voice.type = "sawtooth";
    voice.frequency.setValueAtTime(pitch[0], at);
    voice.frequency.linearRampToValueAtTime(pitch[1], at + length * 0.6);
    voice.frequency.linearRampToValueAtTime(pitch[2], at + length);
    const envelope = player.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(VOLUME * 0.5, at + 0.04);
    envelope.gain.setValueAtTime(VOLUME * 0.5, at + length - 0.06);
    envelope.gain.linearRampToValueAtTime(0, at + length);
    for (const frequency of formants) {
      const formant = player.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.value = frequency;
      formant.Q.value = 6;
      voice.connect(formant).connect(envelope);
    }
    envelope.connect(player.destination);
    voice.start(at);
    voice.stop(at + length);
  };
  syllable(start, 0.7, [260, 420, 330], [450, 800]);
  syllable(start + 0.8, 0.16, [520, 600, 480], [800, 1250]);
  syllable(start + 1.02, 0.2, [540, 620, 450], [800, 1250]);
}
