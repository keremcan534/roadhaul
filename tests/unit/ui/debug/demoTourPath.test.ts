import { describe, expect, it } from 'vitest';
import { steeringCurve } from '../../../../src/domain/vehicles/VehicleInput';
import { bayApproach, pathAim, wheelShareFor } from '../../../../src/ui/debug/demoTourPath';

/** Havenport's depot (maps.ts): its yard and bay, both along +z, beside the high street. */
const YARD = { x: -1716, z: -450, headingDegrees: 0, lengthMeters: 44 };
const BAY = { x: -1716, z: -450, headingDegrees: 0, lengthMeters: 16 };

describe('the App Review demo tour', () => {
  it('turns the on-screen wheel as far as the steering wanted needs, along the wheel’s response curve', () => {
    for (const steer of [-1, -0.6, -0.1, 0, 0.05, 0.3, 0.9, 1]) {
      expect(steeringCurve(wheelShareFor(steer))).toBeCloseTo(steer, 4);
    }
    expect(wheelShareFor(3)).toBeCloseTo(1, 4);
  });

  it('lays a way into the bay from the road beside its yard: along the road, across the yard, straight in', () => {
    // On the high street, 60 m before the bay's middle, heading +z (0 rad), 13.5 m beside its line.
    const approach = bayApproach(BAY, YARD, -1702.5, -510, 0);
    expect(approach).not.toBeNull();
    const { path, dirX, dirZ } = approach!;
    expect([dirX, dirZ]).toEqual([0, 1]);
    // It starts where the truck is, stays beside the bay until the yard's near end, and ends on the bay's line.
    expect(path[0]).toBeCloseTo(-60, 6);
    expect(path[3]).toBeCloseTo(path[1]!, 6);
    expect(path[2]).toBeCloseTo(-23, 6);
    expect([path[6], path[7]]).toEqual([0, 0]);
    // Aiming on along it: still on the road before the yard, on the bay's line past its middle.
    expect(pathAim(path, -50, path[1]!, 5).across).toBeCloseTo(path[1]!, 6);
    const past = pathAim(path, 1, 0, 5);
    expect(past.along).toBeCloseTo(6, 6);
    expect(past.across).toBeCloseTo(0, 6);
  });

  it('leaves the bay alone from afar, from inside the yard, or driving across its length', () => {
    expect(bayApproach(BAY, YARD, -1702.5, -700, 0)).toBeNull();
    expect(bayApproach(BAY, YARD, -1702.5, -470, 0)).toBeNull();
    expect(bayApproach(BAY, YARD, -1702.5, -510, Math.PI / 2)).toBeNull();
    // Facing the other way along it, it parks facing that way.
    expect(bayApproach(BAY, YARD, -1729.5, -390, Math.PI)?.dirZ).toBe(-1);
  });
});
