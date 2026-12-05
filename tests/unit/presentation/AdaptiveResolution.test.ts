import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from '../../../src/presentation/AdaptiveResolution';

/**
 * Runs `seconds` of frames at `fps`, `work` of each the main thread's own (a share); returns how many times the
 * scale changed.
 */
function run(resolution: AdaptiveResolution, fps: number, seconds: number, work = 0): number {
  let changes = 0;
  for (let t = 0; t < seconds; t += 1 / fps) {
    if (resolution.frame(1 / fps, work / fps)) changes++;
  }
  return changes;
}

describe('AdaptiveResolution', () => {
  it('waits twice as long to raise the pixels again each time a raise could not be kept', () => {
    /** Exactly one two-second measuring window of frames at `fps`: whether the scale changed at its end. */
    const oneWindow = (resolution: AdaptiveResolution, fps: number): boolean => {
      let changed = false;
      for (let frame = 0; frame < 2 * fps; frame++) {
        changed = resolution.frame((1 / fps) * (1 + 1e-9)) || changed;
      }
      return changed;
    };
    const resolution = new AdaptiveResolution(0.6);
    oneWindow(resolution, 60); // The first window is not measured.
    expect(oneWindow(resolution, 40)).toBe(true); // Slow: down a step.

    // Three quick windows: up again…
    expect([oneWindow(resolution, 60), oneWindow(resolution, 60), oneWindow(resolution, 60)]).toEqual([false, false, true]);
    expect(oneWindow(resolution, 40)).toBe(true); // …which the frames could not keep.

    // Six quick windows now, not three.
    for (let window = 0; window < 5; window++) {
      expect(oneWindow(resolution, 60)).toBe(false);
    }
    expect(oneWindow(resolution, 60)).toBe(true);
  });

  it('keeps the full resolution while frames come as fast as the screen shows them, or the player caps them', () => {
    const resolution = new AdaptiveResolution(0.6);
    run(resolution, 60, 30);
    expect(resolution.scale).toBe(1);
    expect(resolution.targetFps).toBe(60);

    // Capped at 30 a second, 30 is all it aims for.
    const capped = new AdaptiveResolution(0.6);
    capped.setFrameCap(30);
    run(capped, 60, 2);
    run(capped, 30, 30);
    expect(capped.targetFps).toBe(30);
    expect(capped.scale).toBe(1);
  });

  it('trades no pixels for more than 60 frames a second: a 120 Hz screen stays sharp at 70, and lowers them under 48', () => {
    const resolution = new AdaptiveResolution(0.6);
    run(resolution, 120, 3);
    expect(resolution.targetFps).toBe(120);
    run(resolution, 70, 30);
    expect(resolution.scale).toBe(1);
    run(resolution, 40, 4);
    expect(resolution.scale).toBeLessThan(1);

    const capped = new AdaptiveResolution(0.6);
    capped.setFrameCap(60);
    run(capped, 120, 3);
    run(capped, 58, 30);
    expect(capped.targetFps).toBe(60);
    expect(capped.scale).toBe(1);
  });

  it('takes no frame that came early for a quicker screen: only frames that quick in a row', () => {
    const resolution = new AdaptiveResolution(0.6);
    // A 60 Hz screen whose frames' timestamps jitter: now and then one comes 5 ms early, the next 5 ms late.
    for (let i = 0; i < 600; i++) {
      const jitter = i % 7 === 3 ? -0.005 : i % 7 === 4 ? 0.005 : 0;
      resolution.frame(1 / 60 + jitter);
    }
    expect(resolution.targetFps).toBe(60);
    expect(resolution.scale).toBe(1);
    // Two quick frames in a row are not enough either; three are.
    resolution.frame(1 / 120);
    resolution.frame(1 / 120);
    resolution.frame(1 / 60);
    expect(resolution.targetFps).toBe(60);
    run(resolution, 120, 0.05);
    expect(resolution.targetFps).toBe(120);
  });

  it('aims at half the rate when even its fewest pixels cannot keep up, and draws more again', () => {
    const resolution = new AdaptiveResolution(0.6);
    run(resolution, 60, 3);
    // A GPU that draws 40 frames a second whatever the resolution: down to the floor, then 30 aimed at.
    run(resolution, 40, 30);
    expect(resolution.targetFps).toBe(30);
    run(resolution, 40, 60);
    expect(resolution.scale).toBe(1);
    expect(resolution.targetFps).toBe(30);

    // Frames the CPU holds back keep the pixels and the target.
    const cpuBound = new AdaptiveResolution(0.6);
    run(cpuBound, 120, 3, 0.9);
    run(cpuBound, 40, 60, 0.9);
    expect(cpuBound.targetFps).toBe(120);
    expect(cpuBound.scale).toBe(1);

    // A 60 Hz screen's out of reach: 30, as the old floor had it.
    const slow = new AdaptiveResolution(0.6);
    run(slow, 20, 30);
    expect(slow.targetFps).toBe(30);
  });

  it('sees the screen\'s rate afresh after a restart: it may have changed while the game was away', () => {
    const resolution = new AdaptiveResolution(0.6);
    run(resolution, 120, 3);
    expect(resolution.targetFps).toBe(120);
    resolution.restart();
    run(resolution, 60, 3);
    expect(resolution.targetFps).toBe(60);
  });

  it('draws fewer pixels when frames are slow, down to its floor', () => {
    const resolution = new AdaptiveResolution(0.6);

    run(resolution, 20, 2.1); // The first window is not measured.
    expect(resolution.scale).toBe(1);
    run(resolution, 20, 2);
    expect(resolution.scale).toBeCloseTo(0.85, 6);
    run(resolution, 20, 60);
    expect(resolution.scale).toBe(0.6);
  });

  it("keeps its pixels when the main thread's own work makes the frames slow: fewer would only blur the picture", () => {
    const resolution = new AdaptiveResolution(0.6);

    expect(run(resolution, 20, 30, 0.9)).toBe(0);
    expect(resolution.scale).toBe(1);
    // The GPU short of time while the CPU waits: fewer pixels.
    run(resolution, 20, 4, 0.4);
    expect(resolution.scale).toBeLessThan(1);
  });

  it('draws more again only after frames have been quick for a good while', () => {
    const resolution = new AdaptiveResolution(0.6);
    run(resolution, 20, 8);
    const lowered = resolution.scale;

    run(resolution, 60, 4); // Two quick windows: not yet.
    expect(resolution.scale).toBe(lowered);
    run(resolution, 60, 2.2);
    expect(resolution.scale).toBeCloseTo(lowered * 1.1, 6);
    run(resolution, 60, 120);
    expect(resolution.scale).toBe(1);
  });

  it('pays no attention to hitches, and measures afresh after a restart', () => {
    const resolution = new AdaptiveResolution(0.6);
    run(resolution, 60, 4);
    for (let i = 0; i < 20; i++) resolution.frame(0.25); // Tab switches, loading.
    expect(resolution.scale).toBe(1);

    resolution.restart();
    run(resolution, 20, 2.1);
    expect(resolution.scale).toBe(1);
  });

  describe('sharp first', () => {
    /** A phone whose preset draws at 0.75 of the most it may (a 1.5 pixel ratio of 2), with three effects to give up. */
    const phone = () => new AdaptiveResolution(0.5, { baseScale: 0.75, effectSteps: 3, sharpFirst: true });

    it("starts at the preset's sharpness and draws sharper while frames are quick", () => {
      const resolution = phone();
      expect(resolution.scale).toBe(0.75);
      expect(resolution.effectLevel).toBe(0);
      run(resolution, 60, 60);
      expect(resolution.scale).toBeGreaterThan(0.75);
    });

    it('gives up the extra sharpness first, then the effects one by one, then the rate, and only then pixels', () => {
      const resolution = phone();
      run(resolution, 60, 60); // Sharper than the preset.
      expect(resolution.scale).toBeGreaterThan(0.75);

      // Slow at 60: the extra sharpness goes, then the effects; the preset's pixels stay.
      for (let windows = 0; resolution.effectLevel < 3 && windows < 10; windows++) {
        run(resolution, 40, 2);
      }
      expect(resolution.effectLevel).toBe(3);
      expect(resolution.scale).toBe(0.75);
      expect(resolution.targetFps).toBe(60);
      run(resolution, 40, 2.5); // Still slow without them: it aims at an even 30 instead, keeping the pixels.
      expect(resolution.targetFps).toBe(30);
      expect(resolution.scale).toBe(0.75);

      run(resolution, 20, 30); // Slow even at 30: only now fewer pixels, down to the floor.
      expect(resolution.scale).toBeLessThan(0.75);
      expect(resolution.scale).toBeGreaterThanOrEqual(0.5);
    });

    it("comes back the other way: the pixels to the preset's, then the effects, then sharper", () => {
      const resolution = phone();
      for (let windows = 0; resolution.targetFps > 30 && windows < 12; windows++) {
        run(resolution, 40, 2);
      }
      run(resolution, 20, 30);
      expect(resolution.scale).toBeLessThan(0.75);
      expect(resolution.effectLevel).toBe(3);

      // An even 30 kept with time to spare.
      run(resolution, 30, 600);
      expect(resolution.scale).toBeGreaterThanOrEqual(0.75);
      expect(resolution.effectLevel).toBe(0);
    });

    it('keeps its pixels for frames the CPU makes slow', () => {
      const resolution = phone();
      run(resolution, 20, 20, 0.9);
      expect(resolution.scale).toBe(0.75);
      expect(resolution.effectLevel).toBe(0);
    });
  });
});

