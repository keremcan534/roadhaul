import type { RectangleDefinition } from '../../data/definitions/MapDefinition';
import { steeringCurve } from '../../domain/vehicles/VehicleInput';

/*
 * The App Review demo tour's geometry (demoTour.ts): how far to turn the on-screen wheel, and the way into a loading
 * bay from the road beside its yard. No DOM here, so it is tested on its own (tests/unit/ui/debug).
 */

/** The on-screen wheel's share of its full turn for `steer` (-1 … 1): steeringCurve's inverse, by bisection. */
export function wheelShareFor(steer: number): number {
  const target = Math.max(-1, Math.min(1, steer));
  let low = -1;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (steeringCurve(middle) < target) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return (low + high) / 2;
}

/** A bay or a yard: its middle, the way its length runs (either way), and its length. */
export type Bay = Pick<RectangleDefinition, 'x' | 'z' | 'headingDegrees' | 'lengthMeters'>;

/** The way into a bay, in the bay's own frame: [along, across] points, meters from its middle. */
export interface BayApproach {
  readonly path: Float64Array;
  /** The bay's length, the way the truck faces along it. */
  readonly dirX: number;
  readonly dirZ: number;
}

/**
 * The way into the target bay from a truck on the road beside its yard, driving along the bay's length: along the
 * road to the yard's near end, across the yard into the bay's line, then straight in. Null when the truck is not
 * there yet (or not driving that way).
 */
export function bayApproach(bay: Bay, yard: Bay, x: number, z: number, heading: number): BayApproach | null {
  const bayHeading = (bay.headingDegrees * Math.PI) / 180;
  let dirX = Math.sin(bayHeading);
  let dirZ = Math.cos(bayHeading);
  const facing = dirX * Math.sin(heading) + dirZ * Math.cos(heading);
  if (Math.abs(facing) < 0.85) {
    return null;
  }
  // The way the truck faces along the bay (it parks facing either way).
  if (facing < 0) {
    dirX = -dirX;
    dirZ = -dirZ;
  }
  const along = (x - bay.x) * dirX + (z - bay.z) * dirZ;
  const across = (x - bay.x) * dirZ - (z - bay.z) * dirX;
  const yardStart = (yard.x - bay.x) * dirX + (yard.z - bay.z) * dirZ - yard.lengthMeters / 2;
  if (along > yardStart - 6 || along < yardStart - 60 || Math.abs(across) > 30) {
    return null;
  }
  // The road, the yard's near end, the bay's line, the bay's middle, and on past it (for aiming).
  return { path: new Float64Array([along, across, yardStart - 1, across, -7, across * 0.08, 0, 0, 40, 0]), dirX, dirZ };
}

/** The point `ahead` meters on along a [along, across] path, from the path's point nearest (along, across). */
export function pathAim(path: Float64Array, along: number, across: number, ahead: number): { along: number; across: number } {
  let segment = 0;
  let nearest = Number.POSITIVE_INFINITY;
  let share = 0;
  for (let k = 0; k + 3 < path.length; k += 2) {
    const dx = path[k + 2]! - path[k]!;
    const dy = path[k + 3]! - path[k + 1]!;
    const length2 = dx * dx + dy * dy;
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((along - path[k]!) * dx + (across - path[k + 1]!) * dy) / length2)) : 0;
    const distance = (path[k]! + dx * t - along) ** 2 + (path[k + 1]! + dy * t - across) ** 2;
    if (distance < nearest) {
      nearest = distance;
      share = t;
      segment = k;
    }
  }
  let left = ahead;
  for (let k = segment; ; k += 2) {
    const dx = path[k + 2]! - path[k]!;
    const dy = path[k + 3]! - path[k + 1]!;
    const length = Math.sqrt(dx * dx + dy * dy);
    const rest = length * (1 - share);
    if (rest >= left || k + 5 >= path.length) {
      const reach = length > 0 ? Math.min(1, share + left / length) : 1;
      return { along: path[k]! + dx * reach, across: path[k + 1]! + dy * reach };
    }
    left -= rest;
    share = 0;
  }
}

/** The steering (-1 … 1, right positive) for an arc from the rear axle through (x, z): pure pursuit, as AutoPilot steers. */
export function steerThrough(x: number, z: number, vehicle: { readonly x: number; readonly z: number; readonly heading: number }, wheelbase: number, maxSteer: number): number {
  const forwardX = Math.sin(vehicle.heading);
  const forwardZ = Math.cos(vehicle.heading);
  const dx = x - vehicle.x;
  const dz = z - vehicle.z;
  const sideways = dx * -forwardZ + dz * forwardX;
  const distance2 = dx * dx + dz * dz;
  const curvature = distance2 > 1e-6 ? (2 * sideways) / distance2 : 0;
  return Math.max(-1, Math.min(1, Math.atan(curvature * wheelbase) / maxSteer));
}
