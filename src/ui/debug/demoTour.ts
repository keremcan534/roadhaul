import type { GameConfig } from '../../data/config/GameConfig';
import type { DepotDefinition } from '../../data/definitions/MapDefinition';
import { AMBER_LIGHT, RED_LIGHT, signalLight } from '../../domain/traffic/trafficSignals';
import { AutoPilot } from '../../domain/vehicles/autoPilot';
import { createVehicleInput } from '../../domain/vehicles/VehicleInput';
import type { AutoDriveDriving, AutoDriveNavigation, AutoDriveTraffic } from '../../systems/vehicles/AutoDriveService';
import { bayApproach, pathAim, steerThrough, wheelShareFor, type Bay, type BayApproach } from './demoTourPath';

/*
 * App Review video only (codemagic.yaml, workflow ios-sim-video): a tour that plays the game after launch so the iOS
 * Simulator can be recorded. It is compiled in only when VITE_DEMO_TOUR=1 at build time (vite.config.ts turns that
 * into the constant __DEMO_TOUR__, main.ts starts it); a normal build holds none of it, which scripts/check-tour.mjs
 * checks after every `npm run build`.
 *
 * Every touch is a real DOM event on the control a player would touch (pointerdown / pointerup / click on buttons; the
 * gas and brake pedals held down; the on-screen wheel grabbed at its rim and turned with pointermove), with a circle
 * where the finger is. The drive reads the contract's route as the player reads the blue line: the game's own
 * route-following driver (AutoPilot) says how far to turn the wheel and how fast to go, and the tour turns the wheel
 * and works the pedals to match, at a modest pace; beside the pickup's yard it steers along a path of its own into the
 * bay's lines and holds the brake while the cargo is loaded. Nothing is bought, no ad is opened. A missing control
 * skips its step; nothing here ever throws.
 */

/** Marker class of the finger circle; scripts/check-tour.mjs looks for it in the built files. */
export const TOUR_MARK = 'rh-demo-tour';

/** What the tour reads of the game to drive. */
export interface DemoTourHooks {
  /** Settles when the ads have started (the consent form and the tracking question answered) or failed to. */
  readonly ads: Promise<unknown>;
  readonly driving: AutoDriveDriving;
  readonly navigation: AutoDriveNavigation;
  readonly traffic: AutoDriveTraffic;
  readonly speedLimitsKmh: GameConfig['traffic']['speedLimitsKmh'];
  /** The contract's next bay (MissionService): the pickup until the cargo is loaded, then the delivery. */
  readonly missions: { readonly target: { readonly kind: 'pickup' | 'delivery'; readonly depot: DepotDefinition } | null };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Pause between steps. */
const STEP = 1600;
/** How long the tour drives, at most, ms: to the pickup, into its bay, loaded, and on toward the delivery. */
const DRIVE_MS = 52_000;
/** The tour's top speed, m/s (about 38 km/h): the simulator draws slowly, and a calm drive reads better. */
const TOUR_TOP_SPEED = 10.5;
/** On the route alone it stops this far short of its end, meters (the bays are off the road, in yards). */
const STOP_SHORT_METERS = 35;
/** The control loop's period, ms, and how fast the wheel may turn, radians a second (a hand's pace). */
const TICK_MS = 80;
const WHEEL_RATE = 3.2;
/** The on-screen wheel's full turn, radians (TouchControls' MAX_WHEEL_ANGLE). */
const MAX_WHEEL_ANGLE = (120 * Math.PI) / 180;
/** Pointer ids: each finger its own, as on a touch screen. */
const TAP_POINTER = 1;
const WHEEL_POINTER = 11;
const GAS_POINTER = 12;
const BRAKE_POINTER = 13;

const $ = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);
const visible = (node: Element | null): node is HTMLElement =>
  node !== null && node.isConnected && node.getClientRects().length > 0 && !(node as HTMLElement).closest('[hidden]');
/** The first element of the selectors that is on screen. */
function firstVisible(...selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    for (const node of document.querySelectorAll<HTMLElement>(selector)) {
      if (visible(node)) {
        return node;
      }
    }
  }
  return null;
}
const state = (name: string): string | undefined => document.documentElement.dataset[name];

async function waitFor<T>(check: () => T | null | undefined | false, ms: number): Promise<T | null> {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const found = check();
      if (found) {
        return found;
      }
    } catch {
      // Checked again.
    }
    if (Date.now() > end) {
      return null;
    }
    await sleep(100);
  }
}

/** A finger on the screen: a circle that stays while it is down, moves with it, and fades as it lifts. */
class Finger {
  private readonly dot: HTMLDivElement;

  constructor(x: number, y: number) {
    const size = 44;
    this.dot = document.createElement('div');
    this.dot.className = TOUR_MARK;
    this.dot.style.cssText =
      `position:fixed;left:0;top:0;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;border-radius:50%;` +
      'background:rgba(255,255,255,.42);border:3px solid rgba(20,28,40,.6);box-shadow:0 0 10px rgba(0,0,0,.3);' +
      'pointer-events:none;z-index:2147483647;';
    this.move(x, y);
    document.body.append(this.dot);
  }

  move(x: number, y: number): void {
    this.dot.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }

  lift(): void {
    const dot = this.dot;
    try {
      dot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out', fill: 'forwards' });
    } catch {
      // No Web Animations: it just goes.
    }
    setTimeout(() => dot.remove(), 500);
  }
}

function pointer(target: Element, type: string, id: number, x: number, y: number, buttons: number): void {
  const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons };
  const Pointer = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  target.dispatchEvent(new Pointer(type, { ...init, pointerId: id, pointerType: 'touch', isPrimary: id === TAP_POINTER }));
}

function centre(node: HTMLElement): { x: number; y: number } {
  const box = node.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** A tap on the element's middle: the circle, then pointerdown / pointerup / click. False when it is not on screen. */
function tap(node: HTMLElement | null): boolean {
  try {
    if (!visible(node)) {
      return false;
    }
    const box = node.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) {
      node.scrollIntoView({ block: 'center' });
    }
    const { x, y } = centre(node);
    const finger = new Finger(x, y);
    pointer(node, 'pointerdown', TAP_POINTER, x, y, 1);
    pointer(node, 'pointerup', TAP_POINTER, x, y, 0);
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 }));
    setTimeout(() => finger.lift(), 220);
    return true;
  } catch {
    return false;
  }
}

/** A pedal held down by its own finger until let go. */
class Pedal {
  private finger: Finger | null = null;
  private node: HTMLElement | null = null;
  /** When it last went down or up, ms. */
  changedAt = 0;

  constructor(
    private readonly selector: string,
    private readonly id: number,
  ) {}

  get down(): boolean {
    return this.finger !== null;
  }

  press(): void {
    const node = $(this.selector);
    if (this.finger !== null || !visible(node)) {
      return;
    }
    const { x, y } = centre(node);
    this.node = node;
    this.finger = new Finger(x, y);
    this.changedAt = performance.now();
    pointer(node, 'pointerdown', this.id, x, y, 1);
  }

  release(): void {
    if (this.finger === null || this.node === null) {
      return;
    }
    const { x, y } = centre(this.node);
    pointer(this.node, 'pointerup', this.id, x, y, 0);
    this.finger.lift();
    this.finger = null;
    this.changedAt = performance.now();
  }
}

/** The on-screen wheel, held at its rim: turned to an angle by moving the finger round it. */
class Wheel {
  private finger: Finger | null = null;
  private node: HTMLElement | null = null;
  /** The finger's angle round the wheel's centre (screen, clockwise), and the wheel's own turn, radians. */
  private fingerAngle = -Math.PI / 2;
  angle = 0;

  /** Grabs the wheel at the top of its rim; false when it is not on screen. */
  grab(): boolean {
    const node = $('.steering-wheel');
    if (!visible(node)) {
      return false;
    }
    if (this.finger !== null && this.node === node && node.classList.contains('is-held')) {
      return true;
    }
    this.let();
    this.node = node;
    // Where it stands now (a released wheel springs back to the middle): read from its drawn turn.
    this.angle = Number(/rotate\((-?[\d.]+)rad\)/.exec(node.style.transform)?.[1] ?? 0) || 0;
    this.fingerAngle = -Math.PI / 2;
    const point = this.point();
    this.finger = new Finger(point.x, point.y);
    pointer(node, 'pointerdown', WHEEL_POINTER, point.x, point.y, 1);
    return true;
  }

  /** Turns it toward `target` radians (clockwise is positive), no faster than a hand would in `seconds`. */
  turnToward(target: number, seconds: number): void {
    if (this.finger === null || this.node === null) {
      return;
    }
    const goal = Math.max(-MAX_WHEEL_ANGLE, Math.min(MAX_WHEEL_ANGLE, target));
    const most = WHEEL_RATE * seconds;
    const delta = Math.max(-most, Math.min(most, goal - this.angle));
    if (Math.abs(delta) < 0.004) {
      return;
    }
    this.angle += delta;
    this.fingerAngle += delta;
    const point = this.point();
    this.finger.move(point.x, point.y);
    pointer(this.node, 'pointermove', WHEEL_POINTER, point.x, point.y, 1);
  }

  /** Lets go: the wheel springs back by itself. */
  let(): void {
    if (this.finger !== null && this.node !== null) {
      const point = this.point();
      pointer(this.node, 'pointerup', WHEEL_POINTER, point.x, point.y, 0);
      this.finger.lift();
    }
    this.finger = null;
  }

  /** The finger on the rim (a little outside it, where the wheel turns one for one with the finger). */
  private point(): { x: number; y: number } {
    const node = this.node!;
    const { x, y } = centre(node);
    const radius = node.offsetWidth * 0.45;
    return { x: x + Math.cos(this.fingerAngle) * radius, y: y + Math.sin(this.fingerAngle) * radius };
  }
}

/** The nearest thing to stop for ahead in the truck's lane (a vehicle's back or a red light), meters, and its speed. */
function obstacleAhead(hooks: DemoTourHooks): { meters: number; speed: number } {
  const { vehicle, definition, world } = hooks.driving;
  const front = definition.body.wheelbaseMeters + (definition.body.lengthMeters - definition.body.wheelbaseMeters) / 2;
  const forwardX = Math.sin(vehicle.heading);
  const forwardZ = Math.cos(vehicle.heading);
  let meters = Number.POSITIVE_INFINITY;
  let speed = 0;
  const traffic = hooks.traffic.simulation;
  if (traffic !== null) {
    for (let i = 0; i < traffic.capacity; i++) {
      if (traffic.active[i] === 0) {
        continue;
      }
      const dx = traffic.x[i]! - vehicle.x;
      const dz = traffic.z[i]! - vehicle.z;
      const ahead = dx * forwardX + dz * forwardZ;
      const side = dx * -forwardZ + dz * forwardX;
      if (ahead < front || ahead > 70 || Math.abs(side) > 2.3 + ahead * 0.04) {
        continue;
      }
      const gap = ahead - front - 2.8;
      if (gap < meters) {
        meters = gap;
        speed = Math.max(0, traffic.speed[i]! * Math.cos(traffic.heading[i]! - vehicle.heading));
      }
    }
  }
  const signals = hooks.traffic.signalsOf(world);
  const seconds = hooks.traffic.signalSeconds;
  if (signals !== null && seconds !== null) {
    for (const line of signals.stopLines) {
      if (line.dirX * forwardX + line.dirZ * forwardZ < 0.7) {
        continue;
      }
      const dx = line.x - vehicle.x;
      const dz = line.z - vehicle.z;
      const ahead = dx * forwardX + dz * forwardZ - front;
      if (ahead < 0 || ahead > 70 || Math.abs(dx * -forwardZ + dz * forwardX) > line.halfWidth + 1.5) {
        continue;
      }
      const light = signalLight(seconds, line.group);
      if ((light === RED_LIGHT || (light === AMBER_LIGHT && ahead > 18)) && ahead < meters) {
        meters = ahead;
        speed = 0;
      }
    }
  }
  return { meters, speed };
}

/**
 * The drive, as a player plays the first contract: the parking brake let off if it is on, the wheel held, and the
 * pedals worked to the speed the route allows; beside the pickup's yard, slowly in and into the bay's lines, the brake
 * held while the cargo goes in; then on along the route toward the delivery for the rest of DRIVE_MS, and a stop.
 */
async function drive(hooks: DemoTourHooks): Promise<void> {
  const gas = new Pedal('.pedal--gas', GAS_POINTER);
  const brake = new Pedal('.pedal--brake', BRAKE_POINTER);
  const wheel = new Wheel();
  const pilot = new AutoPilot();
  const input = createVehicleInput();
  const truck = { x: 0, z: 0, heading: 0, speed: 0, wheelbaseMeters: 1, maxSteerAngle: 0.6, steerLateralLimit: 3 };
  const limits = { speedLimit: 0, obstacleMeters: Number.POSITIVE_INFINITY, obstacleSpeed: 0, stopAlongMeters: 0 };
  /** Into the pickup's bay: the way in, while parking; then parked since (ms), until loaded. */
  let parking: { readonly approach: BayApproach; readonly bay: Bay } | null = null;
  let parkedAt: number | null = null;
  let parkTried = false;
  let loggedAt = 0;
  try {
    if ($('.touch-controls')?.dataset.parkingBrake === 'on') {
      tap($('.brake-switch--parking'));
      await sleep(900);
    }
    const started = performance.now();
    let last = started;
    let stop = false;
    while (performance.now() - started < DRIVE_MS && !stop) {
      await sleep(TICK_MS);
      const now = performance.now();
      const seconds = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (state('gameState') !== 'driving' || state('panel') === 'open' || !hooks.driving.isDriving) {
        // A dialog over the road: hands off until it is gone.
        gas.release();
        brake.release();
        wheel.let();
        continue;
      }
      if (!wheel.grab()) {
        continue;
      }
      const { vehicle, definition, world } = hooks.driving;
      const wheelbase = definition.body.wheelbaseMeters;
      const maxSteer = (definition.handling.maxSteerAngleDegrees * Math.PI) / 180;
      const speed = vehicle.speed;
      const target = hooks.missions.target;
      let wanted = 0;
      let steer = 0;

      if (parkedAt !== null) {
        // In the bay: the brake held while the cargo goes in; on once it is loaded (or after a while, either way).
        gas.release();
        brake.press();
        if (target?.kind !== 'pickup' || now - parkedAt > 14_000) {
          parkedAt = null;
          parking = null;
          await sleep(1500);
          brake.release();
        }
        continue;
      }
      if (parking === null && !parkTried && target?.kind === 'pickup') {
        const approach = bayApproach(target.depot.bay, target.depot.yard, vehicle.x, vehicle.z, vehicle.heading);
        if (approach !== null) {
          parking = { approach, bay: target.depot.bay };
          parkTried = true;
          console.info('[demo tour] into the pickup bay');
        }
      }
      if (parking !== null) {
        // Into the bay at a walking pace, the truck's middle stopping at the bay's.
        const { approach, bay } = parking;
        const { dirX, dirZ } = approach;
        const half = wheelbase / 2;
        const along = (vehicle.x - bay.x) * dirX + (vehicle.z - bay.z) * dirZ + half;
        const across = (vehicle.x - bay.x) * dirZ - (vehicle.z - bay.z) * dirX;
        const aim = pathAim(approach.path, along, across, 4.5 + Math.max(0, speed) * 0.9);
        // The arc is the rear axle's: aim it at the point the truck's middle should pass, less half the wheelbase.
        const aimAlong = aim.along - half;
        steer = steerThrough(bay.x + aimAlong * dirX + aim.across * dirZ, bay.z + aimAlong * dirZ - aim.across * dirX, vehicle, wheelbase, maxSteer);
        const left = -along;
        // On along the road at a town pace, slower across the yard, walking pace into the lines.
        wanted = left <= 0.3 ? 0 : Math.min(left > 30 ? 8 : left > 14 ? 4 : 2.6, Math.sqrt(2 * 0.9 * Math.max(0, left - 0.3)));
        if (left <= 0.6 && Math.abs(speed) < 0.25) {
          parkedAt = now;
          console.info(`[demo tour] parked ${left.toFixed(1)} m short, ${across.toFixed(1)} m across`);
        } else if (left < -5) {
          parking = null; // Past it: on with the route.
        }
      } else {
        const route = hooks.navigation.route;
        if (!hooks.navigation.hasRoute || route === null || route.count < 2) {
          gas.release();
          continue;
        }
        truck.x = vehicle.x;
        truck.z = vehicle.z;
        truck.heading = vehicle.heading;
        truck.speed = speed;
        truck.wheelbaseMeters = wheelbase;
        truck.maxSteerAngle = maxSteer;
        truck.steerLateralLimit = definition.handling.maxLateralAccelerationG * 9.81;
        const road = world.roads[route.road[0]!];
        const roadLimit = (road === undefined ? 50 : hooks.speedLimitsKmh[road.kind]) / 3.6;
        limits.speedLimit = Math.min(TOUR_TOP_SPEED, roadLimit * 0.9, (definition.maxSpeedKmh / 3.6) * 0.9);
        const ahead = obstacleAhead(hooks);
        limits.obstacleMeters = ahead.meters;
        limits.obstacleSpeed = ahead.speed;
        const end = route.along[route.count - 1]!;
        limits.stopAlongMeters = end - STOP_SHORT_METERS;
        // The route's way on must lie ahead (no turning round in a yard): otherwise the drive ends here.
        const k = Math.min(route.count - 1, 6);
        const onAhead = (route.x[k]! - vehicle.x) * Math.sin(vehicle.heading) + (route.z[k]! - vehicle.z) * Math.cos(vehicle.heading) > 0;
        if (onAhead) {
          wanted = pilot.input(route, world.roads, truck, limits, input);
          steer = input.steer;
        }
        stop = wanted < 0.3 && Math.abs(speed) < 0.3 && (!onAhead || end - route.along[0]! < STOP_SHORT_METERS + 25);
      }
      // The wheel where the steering wants it (the screen turns clockwise for right, as steer does).
      wheel.turnToward(wheelShareFor(steer) * MAX_WHEEL_ANGLE, seconds);
      // The pedals, held and let go like a foot: a little either side of the speed wanted, not flicked faster than a foot would.
      const settled = (pedal: Pedal) => now - pedal.changedAt > 300;
      if (speed > wanted + 1 || (wanted < 0.3 && speed > 0.2)) {
        if (settled(gas)) gas.release();
        if (!gas.down) brake.press();
      } else if (speed < wanted - 0.5) {
        if (settled(brake)) brake.release();
        if (!brake.down) gas.press();
      } else {
        if (settled(gas)) gas.release();
        if (settled(brake)) brake.release();
      }
      if (now - loggedAt > 3000) {
        loggedAt = now;
        console.info(
          `[demo tour] ${(speed * 3.6).toFixed(0)} km/h (wanted ${(wanted * 3.6).toFixed(0)}), steer ${steer.toFixed(2)}, wheel ${wheel.angle.toFixed(2)} rad, ${state('missionState')}`,
        );
      }
    }
    // A stop: off the gas, the brake held until the truck stands, the wheel let go.
    gas.release();
    await sleep(300);
    brake.press();
    await waitFor(() => Math.abs(hooks.driving.vehicle.speed) < 0.3, 8000);
    await sleep(500);
    brake.release();
    wheel.let();
  } finally {
    gas.release();
    brake.release();
    wheel.let();
  }
}

/** One step: never throws, a failure only skips it. */
async function step(name: string, run: () => Promise<unknown> | unknown): Promise<void> {
  try {
    console.info(`[demo tour] ${name}`);
    await run();
  } catch (error) {
    console.warn(`[demo tour] step "${name}" skipped:`, error);
  }
}

const atMenu = () => state('gameState') === 'mainMenu' && visible($('.main-menu'));

/** The tour, from the main menu to the main menu again (about a hundred seconds). */
export async function runDemoTour(hooks: DemoTourHooks): Promise<void> {
  try {
    console.info('[demo tour] starting');
    // The orientation the app came up in, for the workflow that turns the simulator's recording upright.
    const angle = (screen.orientation as ScreenOrientation | undefined)?.angle ?? (window as { orientation?: number }).orientation;
    console.info(`[demo tour] orientation ${String(angle)} ${innerWidth}x${innerHeight}`);
    // The consent form and the tracking question may be up (both native): wait for the ads to start, ~10 s at most.
    // On the simulator Google serves test ads only, and the tour never opens one.
    await Promise.race([hooks.ads.catch(() => undefined), sleep(10_000)]);
    if (!(await waitFor(atMenu, 30_000))) {
      console.warn('[demo tour] no main menu');
    }
    await sleep(3000);

    // 1. A new company, under the name the game suggests: straight onto the road.
    await step('found a company', async () => {
      if (!tap($('[data-action="new-company"]'))) return;
      const start = await waitFor(() => firstVisible('[data-action="start-company"]'), 5000);
      await sleep(2200);
      tap(start);
      await waitFor(() => state('gameState') === 'driving', 30_000);
      await sleep(3000);
    });

    // 2. The job board: the first contract, the one the tutorial points to.
    await step('take a contract', async () => {
      if (!tap(firstVisible('[data-action="dock-jobs"]'))) return;
      await waitFor(() => state('panel') === 'open', 5000);
      await sleep(2600);
      const accept = firstVisible(
        '.job-card--tutorial [data-action="accept"]',
        '.job-card[data-mission-id="first_package"] [data-action="accept"]',
        '.job-card [data-action="accept"]',
      );
      if (accept !== null && accept.getBoundingClientRect().bottom > innerHeight) {
        accept.scrollIntoView({ block: 'center', behavior: 'smooth' });
        await sleep(900);
      }
      tap(accept);
      await waitFor(() => state('panel') === 'none', 5000);
      await sleep(2000);
    });

    // 3. The drive: wheel and pedals, along the blue line.
    await step('drive', () => drive(hooks));
    await sleep(1200);

    // 4. The map, from the minimap: the route to the pickup, a zoom, and back on the road.
    await step('map', async () => {
      if (!tap(firstVisible('[data-action="open-map"]'))) return;
      if (!(await waitFor(() => firstVisible('[data-action="close-map"]'), 5000))) return;
      await sleep(2600);
      tap(firstVisible('[data-action="map-zoom-in"]'));
      await sleep(2000);
      tap(firstVisible('[data-action="map-truck"]'));
      await sleep(2000);
      tap(firstVisible('[data-action="close-map"]'));
      await sleep(STEP);
    });

    // 5. Pause, and the main menu (the contract waits where the truck stands).
    await step('main menu', async () => {
      if (state('gameState') !== 'mainMenu') {
        if (!tap(firstVisible('[data-action="pause"]', '.pause-button'))) return;
        const menu = await waitFor(() => firstVisible('[data-action="pause-main-menu"]'), 5000);
        await sleep(1800);
        tap(menu);
      }
      await waitFor(atMenu, 15_000);
      await sleep(2200);
    });

    // 6. The shop: its products as the App Store gives them (none on a simulator: the shop says so). Nothing is bought.
    await step('shop', async () => {
      if (!tap(firstVisible('[data-action="shop"]'))) {
        console.info('[demo tour] no shop button (the App Store is not available here)');
        return;
      }
      await waitFor(() => firstVisible('[data-action="close-shop"]'), 4000);
      await sleep(4000);
      tap(firstVisible('[data-action="close-shop"]'));
      await sleep(STEP);
    });

    // 7. Settings: a look down the page, and closed again.
    await step('settings', async () => {
      if (!tap(firstVisible('.main-menu [data-action="settings"]', '[data-action="settings"]'))) return;
      const close = await waitFor(() => firstVisible('[data-action="close-settings"]'), 4000);
      if (close === null) return;
      await sleep(2200);
      const scroller = [...document.querySelectorAll<HTMLElement>('.settings, .settings *')].find(
        (node) => visible(node) && node.scrollHeight > node.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(node).overflowY),
      );
      if (scroller !== undefined) {
        scroller.scrollBy({ top: Math.min(420, scroller.scrollHeight - scroller.clientHeight), behavior: 'smooth' });
        await sleep(2400);
        scroller.scrollBy({ top: -scroller.scrollTop, behavior: 'smooth' });
        await sleep(1400);
      }
      tap(firstVisible('[data-action="close-settings"]'));
      await sleep(STEP);
    });

    // 8. The end: the main menu, with the new company's card.
    await waitFor(atMenu, 5000);
    await sleep(3000);
    console.info('[demo tour] done');
  } catch (error) {
    console.warn('[demo tour] stopped:', error);
  }
}
