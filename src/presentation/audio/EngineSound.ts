import { createEngineLoopMix, createEngineTone, engineLoopMix, engineTone } from './soundModel';

/** The engine at its loudest: kept light, a sound under the drive rather than over it ("hafif yeterli"). */
const ENGINE_VOLUME = 0.25;
/** Seconds for a level or a speed to settle: quick enough to follow the pedal, slow enough not to click. */
const SMOOTHING_SECONDS = 0.06;
/**
 * The diesel's body: a lift round its low chug, where a phone's speaker still plays (lower, it plays nothing),
 * a little more as it works ("the engine sound must get better", a player, December 2026). Hz, Q and decibels.
 */
const BODY_HZ = 280;
const BODY_Q = 0.8;
const BODY_IDLE_DB = 3;
const BODY_PULLING_DB = 6;

/** One loop of the engine running steadily: the engine speed it runs at, and its sound, the first `seconds` of `buffer`. */
export interface EngineLoop {
  readonly rpm: number;
  readonly buffer: AudioBuffer;
  readonly seconds: number;
}

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly level: GainNode;
}

/**
 * The truck's diesel, from a recording: loops of a real engine running at
 * a few speeds (engineLoops.ts), the two nearest the engine's speed cross-
 * faded and each played a little faster or slower to meet it
 * (soundModel.engineLoopMix), its low chug lifted (more under load).
 * Load and revs lift it and open a low-pass;
 * coasting it is softer and muffled (soundModel.engineTone). Silent until
 * play() is given the loops.
 *
 * `update()` only moves parameters and allocates nothing.
 */
export class EngineSound {
  private readonly mix: GainNode;
  private readonly body: BiquadFilterNode;
  private readonly brightness: BiquadFilterNode;
  private readonly level: GainNode;
  private readonly tone = createEngineTone();
  private voices: readonly Voice[] = [];
  private loopRpms: readonly number[] = [];
  private loopMix = createEngineLoopMix(0);

  constructor(
    private readonly context: BaseAudioContext,
    destination: AudioNode,
  ) {
    this.mix = context.createGain();
    this.body = context.createBiquadFilter();
    this.body.type = 'peaking';
    this.body.frequency.value = BODY_HZ;
    this.body.Q.value = BODY_Q;
    this.body.gain.value = BODY_IDLE_DB;
    this.brightness = context.createBiquadFilter();
    this.brightness.type = 'lowpass';
    this.brightness.Q.value = 0.5;
    this.level = context.createGain();
    this.level.gain.value = 0;
    this.mix.connect(this.body).connect(this.brightness).connect(this.level).connect(destination);
  }

  /** Starts the loops, silent until update() turns them up. Only the first call counts. */
  play(loops: readonly EngineLoop[]): void {
    if (this.voices.length > 0 || loops.length === 0) {
      return;
    }
    const rising = [...loops].sort((a, b) => a.rpm - b.rpm);
    this.voices = rising.map((loop, index) => {
      const source = this.context.createBufferSource();
      source.buffer = loop.buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = loop.seconds;
      const level = this.context.createGain();
      level.gain.value = 0;
      source.connect(level).connect(this.mix);
      // Each from its own place, so no two loops pass the same moment of the recording together.
      source.start(0, (index * 0.37 * loop.seconds) % loop.seconds);
      return { source, level };
    });
    this.loopRpms = rising.map((loop) => loop.rpm);
    this.loopMix = createEngineLoopMix(rising.length);
  }

  /**
   * Per frame: the engine at `rpm` working at `load` (0..1), for an engine
   * that idles at `idleRpm` and revs to `maxRpm`; silent unless `audible`.
   * Allocation-free.
   */
  update(audible: boolean, rpm: number, load: number, idleRpm: number, maxRpm: number, now: number): void {
    const tone = engineTone(this.tone, rpm, load, idleRpm, maxRpm);
    follow(this.brightness.frequency, tone.cutoff, now);
    follow(this.body.gain, BODY_IDLE_DB + (BODY_PULLING_DB - BODY_IDLE_DB) * Math.min(1, Math.max(0, load)), now);
    follow(this.level.gain, audible ? tone.gain * ENGINE_VOLUME : 0, now);
    const mix = engineLoopMix(this.loopMix, rpm, this.loopRpms);
    for (let index = 0; index < this.voices.length; index++) {
      const voice = this.voices[index]!;
      follow(voice.level.gain, mix.gains[index]!, now);
      follow(voice.source.playbackRate, mix.rates[index]!, now);
    }
  }
}

/** Moves a parameter smoothly toward `value`. */
function follow(parameter: AudioParam, value: number, now: number): void {
  parameter.setTargetAtTime(value, now, SMOOTHING_SECONDS);
}
