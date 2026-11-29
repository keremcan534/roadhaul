import { GameBootstrapper } from './app/GameBootstrapper';
import { ServiceKeys } from './app/ServiceKeys';
import { ConsoleLogger } from './core/logging/ConsoleLogger';
import { err, type Result } from './core/Result';
import { metersPerSecondToKmh } from './core/math/scalar';
import { shiftedClock, systemClock } from './core/time/Clock';
import { formatClock } from './core/time/dayTime';
import { FixedTimestep } from './core/time/FixedTimestep';
import { GameLoop } from './core/time/GameLoop';
import { frameRateCap, weatherChoiceFor, type FrameRateChoice, type SteeringMode, type TiltStatus } from './data/config/controls';
import { applyQualityPreset, DEFAULT_GAME_CONFIG, type CrateTier, type QualityLevel } from './data/config/GameConfig';
import { GAME_CONTENT } from './data/content';
import { PLAYER_COMPANY_ID } from './data/definitions/RivalCompanyDefinition';
import type { Credits } from './data/units';
import { validateCompanyName } from './domain/company/companyName';
import type { KnockableKind } from './domain/crash/knockables';
import { CONVOY_FOLLOW_GAPS } from './domain/missions/convoyTrail';
import { bayParkingPose } from './domain/missions/loadingBay';
import { createTrailerPose, type TrailerPose } from './domain/vehicles/semiTrailer';
import type { SaveSummary } from './domain/save/saveSummary';
import { morningMist } from './domain/sky/mist';
import { eclipseMoonlight, eclipseSky } from './domain/sky/eclipses';
import { composeSky, createSkyLook, mixWeather } from './domain/sky/skyLook';
import { pastFirstDelivery } from './domain/tutorial/tutorialSteps';
import { truckLooks } from './domain/vehicles/upgradeBonuses';
import { HOME_START_ID, LEFT_START_ID, nearestDepotCity, type StartPlace } from './domain/world/startPlaces';
import type { DrivingWorld } from './domain/world/DrivingWorld';
import { damagePerformance } from './domain/vehicles/vehicleDamage';
import {
  brakePedalOf,
  combineVehicleInputs,
  createVehicleInput,
  drivePedalOf,
} from './domain/vehicles/VehicleInput';
import { animationFrameScheduler } from './platform/browser/animationFrameScheduler';
import { browserStorage } from './platform/browser/browserStorage';
import {
  applyConfigOverrides,
  requestedDateMs,
  requestedSeason,
  requestedLampLight,
  requestedMist,
  requestedSkyWonder,
  requestedCityIncident,
  requestedRoadEvent,
  requestedSimulations,
  requestedSpawn,
  requestedHills,
  requestedTimeOfDay,
  requestedWetness,
  requestedDirt,
} from './platform/browser/configOverrides';
import { chooseQuality, detectQuality, deviceHints, isEntryGpu, qualitySetting } from './platform/browser/deviceQuality';
import { gpuName } from './platform/browser/gpuName';
import { loadSettings, saveSettings, SETTINGS_KEY } from './platform/browser/deviceSettings';
import { MirroredStorage, restoreMirror, type MirrorFiles } from './platform/native/mirroredStorage';
import { IOS_ADMOB, IOS_ADMOB_TESTING } from './platform/native/iosAdmob';
import { appPlatform, attachNativeApp, isNativeApp } from './platform/native/nativeApp';
import { showFatalError, type FatalErrorText } from './platform/browser/fatalError';
import { Haptics } from './platform/browser/haptics';
import { shareFileInBrowser } from './platform/browser/fileShare';
import type { GateDefinition, RectangleDefinition } from './data/definitions/MapDefinition';
import { lotBackSide, lotPoint } from './presentation/world/lotParts';
import { leavePendingBoot, sessionStorageOf, takePendingBoot } from './platform/browser/pendingBoot';
import { ScreenWake } from './platform/browser/screenWake';
import { KeyboardInput } from './platform/input/KeyboardInput';
import { TiltInput } from './platform/input/TiltInput';
import { CameraRig, SHOWCASE_PAINT_ANGLE, SHOWCASE_PART_ANGLES } from './presentation/cameras/CameraRig';
import { PhotoCamera } from './presentation/cameras/PhotoCamera';
import { CabRadio } from './presentation/audio/CabRadio';
import { RoadEventsView } from './presentation/world/RoadEventsView';
import { AdaptiveResolution } from './presentation/AdaptiveResolution';
import { FramePacing } from './presentation/FramePacing';
import { createSoundState, GameAudio } from './presentation/audio/GameAudio';
import { loadEngineLoops } from './presentation/audio/engineLoops';
import { RenderHost, SOFTWARE_MIN_RESOLUTION_SCALE, isSoftwareRenderer } from './presentation/RenderHost';
import { TruckView, truckViewKey, type TruckViewOptions } from './presentation/vehicles/TruckView';
import { DEFAULT_TRAILER_TEXT, liveryThumbnail } from './presentation/textures/liveryImages';
import { pixelImageUrl } from './presentation/textures/pixelImageUrl';
import type { LiveryPattern } from './data/definitions/LiveryDefinition';
import { CrashEffects } from './presentation/effects/CrashEffects';
import { SlowMotion } from './presentation/effects/SlowMotion';
import { createTruckEffectsState, TruckEffects } from './presentation/vehicles/TruckEffects';
import { DepotView } from './presentation/world/DepotView';
import { HeadOfficeView } from './presentation/world/HeadOfficeView';
import { EnvironmentView } from './presentation/world/EnvironmentView';
import { ShootingStars } from './presentation/world/ShootingStars';
import { GpsRouteView } from './presentation/navigation/GpsRouteView';
import { TrafficSignalView } from './presentation/traffic/TrafficSignalView';
import { TrafficView } from './presentation/traffic/TrafficView';
import { LightningView } from './presentation/weather/LightningView';
import { RainView } from './presentation/weather/RainView';
import { SnowView } from './presentation/weather/SnowView';
import { Thunderstorm } from './presentation/weather/Thunderstorm';
import { LampLighting, type LampLightingOptions } from './presentation/world/LampLighting';
import { PedestrianView, type TruckNearby } from './presentation/world/PedestrianView';
import { WetReflections, type MirroredLamps } from './presentation/world/WetReflections';
import { PrelitMaterials } from './presentation/world/lighting';
import { CitySignView } from './presentation/world/CitySignView';
import { SignBoardView } from './presentation/world/SignBoardView';
import { FieldWorkView } from './presentation/world/FieldWorkView';
import { CityLifeView, FIREWORK_RISE_SECONDS } from './presentation/world/CityLifeView';
import { newsText } from './ui/hq/newsFeed';
import { BirdsView } from './presentation/world/BirdsView';
import { CloudShadows } from './presentation/world/cloudShadows';
import { SeasonShading } from './presentation/world/SeasonShading';
import { FarmlandView } from './presentation/world/FarmlandView';
import { HarbourView } from './presentation/world/HarbourView';
import { RiverView } from './presentation/world/RiverView';
import { ParkView } from './presentation/world/ParkView';
import { SeaView } from './presentation/world/SeaView';
import { RestAreaView } from './presentation/world/RestAreaView';
import { DeckView } from './presentation/world/DeckView';
import { SuspensionBridgeView } from './presentation/world/SuspensionBridgeView';
import { RoadFurnitureView } from './presentation/world/RoadFurnitureView';
import { RoadsideView } from './presentation/world/RoadsideView';
import { SceneryView } from './presentation/world/SceneryView';
import { StreetLampView } from './presentation/world/StreetLampView';
import { WindTurbineView } from './presentation/world/WindTurbineView';
import { TrackView } from './presentation/world/TrackView';
import { createTruckPose, interpolateBodyPose, interpolatePose } from './systems/driving/DrivingService';
import { CLOCK_PRESETS, type ClockPreset } from './systems/weather/TimeOfDayService';
import type { GameState } from './systems/gameState/GameState';
import type { BoostError } from './systems/monetization/MonetizationService';
import type { RepairError } from './systems/vehicles/DamageService';
import type { RefuelError, Refuelled } from './systems/vehicles/FuelService';
import { TurnSignalService } from './systems/vehicles/TurnSignalService';
import { LookAround } from './ui/controls/LookAround';
import { TouchControls } from './ui/controls/TouchControls';
import { PerfOverlay } from './ui/debug/PerfOverlay';
import { runDemoTour } from './ui/debug/demoTour';
import { CompanyHq, type TruckPreview } from './ui/hq/CompanyHq';
import { driverName, truckNumber } from './ui/hq/fleetPage';
import { routeText } from './ui/hq/jobCards';
import type { HqTab } from './ui/hq/hqTabs';
import { objectiveText } from './ui/hq/eventText';
import { HudDock } from './ui/hud/HudDock';
import { Minimap } from './ui/hud/Minimap';
import { MissionHud } from './ui/hud/MissionHud';
import { FerryPanel } from './ui/hud/FerryPanel';
import { RestAreaPanel } from './ui/hud/RestAreaPanel';
import { RolloverPanel } from './ui/hud/RolloverPanel';
import { GraphicsNotice } from './ui/hud/GraphicsNotice';
import { Toasts } from './ui/hud/Toasts';
import { TutorialHint, tutorialShows, type TutorialPlace } from './ui/hud/TutorialHint';
import { chooseLanguage, loadStrings, stringsFor, type Strings } from './ui/i18n';
import { MapPainter } from './ui/map/MapPainter';
import { sketchWorld } from './ui/map/mapSketch';
import { WorldMap } from './ui/map/WorldMap';
import { backAction } from './ui/menus/backAction';
import { TruckWashGame } from './ui/menus/TruckWashGame';
import { YardJamDialog, type YardJamPuzzle } from './ui/menus/YardJamDialog';
import { PlacePanel } from './ui/hud/PlacePanel';
import { PlacesView } from './presentation/world/PlacesView';
import { CabTablet } from './ui/menus/CabTablet';
import { RaceCarsView } from './presentation/vehicles/RaceCarsView';
import { DriverFigureView } from './presentation/vehicles/DriverFigureView';
import { RaceHud } from './ui/hud/RaceHud';
import { OnFootButton } from './ui/hud/OnFootButton';
import { RaceResultDialog } from './ui/menus/RaceResultDialog';
import { RACE_CAR } from './data/content/raceCar';
import { COACH } from './data/content/coach';
import { CoachView } from './presentation/vehicles/CoachView';
import { CoachHud } from './ui/hud/CoachHud';
import { HitchChip } from './ui/hud/HitchChip';
import { HitchhikerView } from './presentation/world/HitchhikerView';
import { CoachResultDialog } from './ui/menus/CoachResultDialog';
import { generateYardJam } from './domain/puzzles/yardJam';
import { locationText } from './ui/hq/truckPage';
import { ControlsDialog } from './ui/menus/ControlsDialog';
import { FerryCrossing } from './ui/menus/FerryCrossing';
import { MainMenu } from './ui/menus/MainMenu';
import { NewCompanyDialog } from './ui/menus/NewCompanyDialog';
import { suggestedCompanyName } from './ui/menus/suggestedCompanyName';
import { PauseMenu, type RoadsideFuelOffer } from './ui/menus/PauseMenu';
import type { CareerShown } from './ui/menus/careerSheet';
import { passRewardText, type RoadPassShown } from './ui/menus/roadPassSheet';
import { backupFileName } from './ui/menus/backupFileName';
import { PhotoMode, type PhotoOutcome } from './ui/menus/PhotoMode';
import { RoadAlert } from './ui/hud/RoadAlert';
import { RadioButton } from './ui/hud/RadioButton';
import { nextRadioChoice } from './data/config/radio';
import { photoFileName } from './ui/photo/photoFileName';
import { photoPicture } from './ui/photo/photoPicture';
import { ResultDialog } from './ui/menus/ResultDialog';
import { ShopDialog } from './ui/menus/ShopDialog';
import { WhatsNewDialog } from './ui/menus/WhatsNewDialog';
import { DEVELOPMENT_BUILD, notesIn, notesToShow } from './ui/menus/whatsNew';
import { DailyRewardDialog } from './ui/menus/DailyRewardDialog';
import { reminderText } from './ui/menus/reminderText';
import { AchievementsDialog } from './ui/menus/AchievementsDialog';
import { CrateDialog, type CratePage, type CratesShown } from './ui/menus/CrateDialog';
import { LevelUpDialog } from './ui/menus/LevelUpDialog';
import { levelUnlocks } from './ui/menus/levelUnlocks';
import { SettingsDialog } from './ui/menus/SettingsDialog';
import './ui/styles.css';

/**
 * Browser entry point and composition root. It boots the headless game
 * services, then adds rendering, input, the menus, the HUD, the frame loop
 * and debug tooling, and wires the game flow: main menu → the world, where
 * the truck waits → the company panel over it (job board, truck, garage,
 * events) → driving the contract → result → the next contract or the road.
 * A company is started or continued from the main menu and saves itself as
 * it goes.
 *
 * `<html data-boot-state>` (booting | ready | error), `data-game-state`,
 * `data-panel`, `data-mission-state`, `data-vehicle`, `data-traffic`,
 * `data-company-trucks` (the fleet's and the rivals' trucks in the traffic),
 * `data-weather` and `data-daylight` let the end-to-end tests follow
 * progress.
 */
/** Slower than this (m/s), the truck counts as standing when the company panel opens: the world goes on around it. */
const PANEL_STANDSTILL_SPEED = 0.5;
/** The northern lights and a rainbow count as seen once they show this strongly on the sky (0..1). */
const AURORA_SEEN = 0.35;
const RAINBOW_SEEN = 0.45;
/** An eclipse counts as seen once its totality shows this well (EnvironmentView.eclipseShown). */
const ECLIPSE_SEEN = 0.4;
/**
 * Drawn in software (RenderHost.softwareRendering): the shadow map at most
 * this size. The plainer world (drawn in software, or on the low preset by an
 * entry GPU: isEntryGpu): this share of the plants and of the clouds.
 */
const SOFTWARE_SHADOW_MAP_SIZE = 1024;
const PLAINER_VEGETATION_SHARE = 0.5;
const PLAINER_CLOUD_SHARE = 0.5;
/**
 * The plainer world's forests wear their simpler far crowns, without their
 * inner trunks and shadows, past this far, meters (TrackView: 450), and its
 * scenery's props (benches, poles, fences, pavements) are drawn this far
 * (SceneryView: 1 km, the world's tiles' reach): both deep in the haze.
 */
const PLAINER_TREE_DETAIL_METERS = 300;
const PLAINER_SCENERY_METERS = 600;
/** The plainer world's street lamps are drawn this far, meters (StreetLampView: 700); their glows at night further. */
const PLAINER_LAMP_POST_METERS = 450;
/** The plainer world's people on the pavements near the camera, at most. */
const PLAINER_PEDESTRIANS = 24;
/**
 * Drawn in software, a frame takes 200 ms or more, half a second on a slow
 * machine; a fixed step, well under a millisecond. Frames simulated up to
 * this long, in up to this many steps, keep the game in real time down to
 * 2 FPS, where the configured caps would slow it to a sixth.
 */
const SOFTWARE_MAX_SIMULATION_DELTA_SECONDS = 0.5;
const SOFTWARE_MAX_STEPS_PER_FRAME = 30;
/** The engine brake's switch is lit while it works at least this hard (VehicleRuntimeState.engineBraking). */
const ENGINE_BRAKE_SHOWN_FROM = 0.15;
/** The gas held this long against the parking brake, the player is told to release it; at most this often, seconds. */
const PARKING_BRAKE_HINT_AFTER_SECONDS = 1.2;
const PARKING_BRAKE_HINT_EVERY_SECONDS = 20;
/**
 * How many lamps light the night (LampLighting), per graphics preset: the
 * nearest street lamps and vehicles. Drawn in software (with ?lamps=1), as
 * few as on the low preset, but the shaders stay whole.
 */
const LAMP_LIGHTS: Readonly<Record<QualityLevel, LampLightingOptions>> = {
  low: { streetLamps: 3, trafficVehicles: 0 },
  medium: { streetLamps: 6, trafficVehicles: 1 },
  high: {},
};
/** How many lamps a wet road mirrors at most (WetReflections), per graphics preset: none on the low one. */
const MIRRORED_LAMPS: Readonly<Record<QualityLevel, number>> = { low: 0, medium: 48, high: 96 };
/** How many people walk the towns' pavements near the camera at most (PedestrianView), per graphics preset. */
const PEDESTRIANS: Readonly<Record<QualityLevel, number>> = { low: 40, medium: 80, high: 140 };
const SOFTWARE_LAMP_LIGHTS: LampLightingOptions = { streetLamps: 3, trafficVehicles: 0 };
/**
 * How hard a crash jolts the view (CameraRig.shake): each thing knocked over
 * and a wreck, struck FULL_SHAKE_SPEED m/s hard (about 55 km/h); harder
 * shakes more, softer less.
 */
const KNOCK_SHAKE: Readonly<Record<KnockableKind, number>> = {
  lamp: 0.35,
  hayBale: 0.3,
  bench: 0.12,
  bin: 0.06,
  busStop: 0.4,
  speedSign: 0.08,
  roadSign: 0.08,
  mailbox: 0.05,
};
const WRECK_SHAKE = 0.8;
const FULL_SHAKE_SPEED = 15;
/** A car wrecked at least this fast (m/s, about 45 km/h) is worth a moment of slow motion. */
const SLOW_MOTION_SPEED = 12.5;
/** A blow (or the truck slamming down) this hard, m/s, jolts the view fully (VehicleCollided). */
const BLOW_SHAKE_SPEED = 8;
/** The truck going over at least this fast (m/s, about 30 km/h) is worth a moment of slow motion. */
const ROLLOVER_SLOW_MOTION_SPEED = 8;
/** The clock's time is kept in the settings this often (seconds), so a closed tab loses little of the day. */
const CLOCK_KEEP_SECONDS = 30;
/** The company panel's fleet page moves its progress bars on this often, seconds. */
const HQ_TICK_SECONDS = 0.5;
/** Debug (`?debug`): F runs the fleet and the rivals this many seconds on. */
const FLEET_FAST_FORWARD_SECONDS = 600;
/** The main menu checks the earnings boost's time left this often, ms. */
const EARNINGS_BOOST_REFRESH_MS = 15_000;
/** How long the toast that the ferry is boarding shows before the game starts again across the water. */
const FERRY_BOARDING_MS = 1_800;
/** How long the toast that a backup was restored shows before the game starts again with it. */
const RESTART_AFTER_RESTORE_MS = 1_200;
/** From the driver's seat no rain falls nearer the eye than this: the windscreen is about a meter ahead. */
const CAB_RAIN_CLEARANCE_METERS = 1.2;
/** From this thick (0..1, morningMist) the mist hides the road ahead: the driver is told. */
const THICK_MIST = 0.5;
/** The game's version (package.json) and its build number (CI; `dev` on a desktop): vite.config.ts sets them. */
declare const __APP_VERSION__: string;
declare const __APP_BUILD__: string;
/** This build's release notes in each language (vite.config.ts: the store listing's changelogs), for What's New. */
declare const __RELEASE_NOTES__: Readonly<Record<string, string>>;
/** The latest releases' notes, newest first (vite.config.ts: the numbered changelogs up to this build), for What's New. */
declare const __RELEASE_HISTORY__: readonly { readonly build: string; readonly notes: Readonly<Record<string, string>> }[];
/** The ads this build shows (vite.config.ts, from ROADHAUL_ADS; docs/RELEASE.md): none, Google's test ads, or the game's own. */
declare const __ADS__: { readonly mode: 'off' | 'test' | 'live'; readonly rewarded: string; readonly interstitial: string };
/**
 * True only in the App Review video's build (VITE_DEMO_TOUR=1, vite.config.ts; codemagic.yaml ios-sim-video): a tour
 * plays the game after launch (ui/debug/demoTour.ts). The literal false in every other build, which leaves it out.
 */
declare const __DEMO_TOUR__: boolean;
/** The privacy policy, published with the game on GitHub Pages (public/privacy.html); Settings link to it. */
const PRIVACY_POLICY_URL = 'https://keremcan534.github.io/roadhaul/privacy.html';

async function start(strings: Strings, mirrorFiles: MirrorFiles | null): Promise<void> {
  const root = document.documentElement;
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  if (canvas === null) {
    throw new Error('Missing <canvas id="game-canvas">.');
  }

  const query = new URLSearchParams(window.location.search);
  // The Android app (Google Play), the iPhone app (the App Store) or a browser: what differs between the stores branches
  // on it, and the Android app keeps every path it had. `?ios` gives a browser the iPhone app's wording.
  const platform = appPlatform(window, window.location.search);
  /** The key of a text that names the phone's store or settings: its iPhone variant (`<key>.ios`) on an iPhone. */
  const storeText = (key: string): string => (platform === 'ios' ? `${key}.ios` : key);
  const local = browserStorage(window);
  const { persistent } = local;
  // In the Android app the keys that matter are also kept in files that Android's backup carries to the player's
  // Google account (the cloud save, mirroredStorage.ts); in the iPhone app, files the phone's own backup keeps.
  const mirrored =
    mirrorFiles !== null && persistent
      ? new MirroredStorage(local.storage, mirrorFiles, (key, error) => logger.warn(`The cloud copy of ${key} was not written.`, error))
      : null;
  mirrored?.mirrorAll();
  const storage = mirrored ?? local.storage;
  // Graphics: `?quality=`, else the player's setting, else what the device can carry. URL flags win over the preset.
  // The phone's settings; sound can change while the game runs.
  let settings = loadSettings(storage);
  const qualityChoice = qualitySetting(query.get('quality'), settings.quality, persistent);
  const device = deviceHints(navigator, gpuName(document));
  const quality = chooseQuality(query.get('quality'), qualityChoice, detectQuality(device));
  const entryGpu = device.gpu !== undefined && isEntryGpu(device.gpu);
  const overridden = applyConfigOverrides(applyQualityPreset(DEFAULT_GAME_CONFIG, quality, entryGpu), query);
  // `?map=metropol` founds new companies in that region (a debug switch: to look round it without the ferry).
  const requestedMap = query.get('map');
  const config =
    requestedMap !== null && GAME_CONTENT.maps.some((map) => map.id === requestedMap)
      ? { ...overridden, newGame: { ...overridden.newGame, startingMapId: requestedMap } }
      : overridden;
  // What the last page asked this start to do: go on in the region the company crossed to, or found a new company.
  const tabStorage = sessionStorageOf(window);
  const pendingBoot = takePendingBoot(tabStorage);
  // Crossing by ferry: the boat rides the swell over the boot screen until the region over the water is ready.
  const crossingTo = pendingBoot?.crossingTo;
  const arrivingCrossing =
    crossingTo !== undefined && GAME_CONTENT.maps.some((map) => map.id === crossingTo)
      ? new FerryCrossing(document, strings, 'arriving', strings.t(`region.${crossingTo}.name`))
      : null;
  const logger = new ConsoleLogger({ sink: console, minLevel: config.debug.logLevel });
  if (!persistent) {
    logger.warn('Storage is unavailable: this game will not be saved after the page closes.');
  }
  // `?date=` sets the calendar the special events run by (tests, previews); the real date otherwise.
  const startDateMs = requestedDateMs(query);
  const clock = startDateMs === null ? systemClock : shiftedClock(systemClock, startDateMs - systemClock.now());
  // `?spawn=x,z,heading` starts a new game there (a debug switch: to look round a place without driving to it).
  const spawn = requestedSpawn(query);
  // `?hills=x,z,radius,height;…` raises hills on the maps (a debug switch: the ground and roads on slopes).
  const hills = requestedHills(query);
  const services = await new GameBootstrapper({
    config,
    content:
      spawn === null && hills === null
        ? GAME_CONTENT
        : {
            ...GAME_CONTENT,
            maps: GAME_CONTENT.maps.map((map) => ({
              ...map,
              // On the map new companies start on only: the same spot on another may lie in its sea.
              ...(spawn === null || map.id !== config.newGame.startingMapId ? {} : { spawn }),
              ...(hills === null ? {} : { terrain: { hills: [...(map.terrain?.hills ?? []), ...hills] } }),
            })),
          },
    logger,
    clock,
    storage,
    localTimeOffsetMinutes: -new Date().getTimezoneOffset(),
  }).boot();

  const content = services.resolve(ServiceKeys.content);
  const events = services.resolve(ServiceKeys.events);
  const gameState = services.resolve(ServiceKeys.gameState);
  const driving = services.resolve(ServiceKeys.driving);
  const horn = services.resolve(ServiceKeys.horn);
  driving.setEngineBrake(settings.engineBrake);
  const traffic = services.resolve(ServiceKeys.traffic);
  const weather = services.resolve(ServiceKeys.weather);
  const timeOfDay = services.resolve(ServiceKeys.timeOfDay);
  const season = services.resolve(ServiceKeys.season);
  const skyWonders = services.resolve(ServiceKeys.skyWonders);
  const roadDirt = services.resolve(ServiceKeys.roadDirt);
  const onFoot = services.resolve(ServiceKeys.onFoot);
  const cityIncidents = services.resolve(ServiceKeys.cityIncidents);
  const news = services.resolve(ServiceKeys.news);
  const shownIncident = requestedCityIncident(query);
  if (shownIncident !== null) {
    cityIncidents.force(shownIncident);
  }

  // The game's clock: the time the player picked and the way it goes (Settings), unless the address sets it
  // (`?time=`, `?weather=dawn|dusk|night`), which stops it there and keeps the player's own for later.
  const requestedTime = requestedTimeOfDay(query);
  timeOfDay.flow = requestedTime === null ? settings.timeFlow : 'stopped';
  timeOfDay.set(
    requestedTime === null
      ? settings.clockMinutes
      : 'minutes' in requestedTime
        ? requestedTime.minutes
        : timeOfDay.timeOf(requestedTime.phase),
  );
  // The season and the weather: as they come, or held as the player picked them (Settings), unless the address sets
  // them (`?season=`, `?weather=`).
  season.hold(requestedSeason(query) ?? (settings.season === 'auto' ? null : settings.season));
  if ((query.get('weather')?.trim() ?? '') === '') {
    weather.hold(settings.weather === 'auto' ? null : settings.weather);
  }
  /** How wet the roads are: the weather's, or as the address keeps them (`?wet=`). */
  const keptWetness = requestedWetness(query);
  /** How dirty the truck looks: the road's, or as the address keeps it (`?dirt=`). */
  const keptDirt = requestedDirt(query);
  /** How thick the morning mist lies: the morning's, or as the address keeps it (`?mist=`). */
  const keptMist = requestedMist(query);
  /** The sky's wonders brought out for a look (`?sky=`). */
  const shownWonder = requestedSkyWonder(query);
  skyWonders.forceAurora(shownWonder === 'aurora');
  // An eclipse every day for a look (`?sky=solar|lunar`), its middle at the clock's time (`?time=` holds it at
  // totality), with the moon new or full as it must be for one.
  if (shownWonder === 'solar' || shownWonder === 'lunar') {
    skyWonders.forceEclipse(shownWonder, timeOfDay.minutes);
    timeOfDay.holdMoonPhase(shownWonder === 'solar' ? 0 : 0.5);
  }
  /** The sky for the time of day with the weather over it, worked out every frame (composeSky). */
  const clearDay = content.weather.get(config.weather.clearWeatherId).look;
  const weatherLook = createSkyLook();
  const skyLook = createSkyLook();
  const missions = services.resolve(ServiceKeys.missions);
  const dailyContracts = services.resolve(ServiceKeys.dailyContracts);
  const navigation = services.resolve(ServiceKeys.navigation);
  const specialEvents = services.resolve(ServiceKeys.specialEvents);
  const tutorial = services.resolve(ServiceKeys.tutorial);
  const economy = services.resolve(ServiceKeys.economy);
  const company = services.resolve(ServiceKeys.company);
  const fuel = services.resolve(ServiceKeys.fuel);
  const damage = services.resolve(ServiceKeys.damage);
  const garage = services.resolve(ServiceKeys.garage);
  const usedTrucks = services.resolve(ServiceKeys.usedTrucks);
  const weeklyCup = services.resolve(ServiceKeys.weeklyCup);
  const roadPass = services.resolve(ServiceKeys.roadPass);
  const upgrades = services.resolve(ServiceKeys.upgrades);
  const fleet = services.resolve(ServiceKeys.fleet);
  const rivals = services.resolve(ServiceKeys.rivals);
  const facilities = services.resolve(ServiceKeys.facilities);
  const rent = services.resolve(ServiceKeys.rent);
  const research = services.resolve(ServiceKeys.research);
  const career = services.resolve(ServiceKeys.career);
  const roadEvents = services.resolve(ServiceKeys.roadEvents);
  const convoy = services.resolve(ServiceKeys.convoy);
  const hitchhikers = services.resolve(ServiceKeys.hitchhikers);
  const places = services.resolve(ServiceKeys.places);
  const autoDrive = services.resolve(ServiceKeys.autoDrive);
  const race = services.resolve(ServiceKeys.race);
  const coachLines = services.resolve(ServiceKeys.coachLines);
  /** The truck waits while another vehicle is driven: a race car or a coach line's coach. */
  const otherVehicle = (): boolean => race.active || coachLines.active;
  const requestedRoad = requestedRoadEvent(query);
  if (requestedRoad === 'stranded') {
    roadEvents.sendStrandedDriver();
  } else if (requestedRoad === 'convoy') {
    convoy.sendConvoy();
  } else if (requestedRoad === 'hitchhiker') {
    hitchhikers.sendHitchhiker();
  }
  const dailyReward = services.resolve(ServiceKeys.dailyReward);
  const review = services.resolve(ServiceKeys.review);
  const reminders = services.resolve(ServiceKeys.reminders);
  const achievements = services.resolve(ServiceKeys.achievements);
  const crates = services.resolve(ServiceKeys.crates);
  const liveries = services.resolve(ServiceKeys.liveries);
  const supplies = services.resolve(ServiceKeys.supplies);
  const quests = services.resolve(ServiceKeys.quests);
  const levelRewards = services.resolve(ServiceKeys.levelRewards);
  const companyTraffic = services.resolve(ServiceKeys.companyTraffic);
  const crashes = services.resolve(ServiceKeys.crashes);
  const session = services.resolve(ServiceKeys.session);
  const monetization = services.resolve(ServiceKeys.monetization);

  // Behind the main menu the starting truck waits at the start of the map, seen from a circling camera.
  // Starting or continuing a company puts its own truck where it was left.
  // The region built: the one asked for, else the saved company's, else the starting region (a new company's).
  const savedRegion = (() => {
    const read = session.readSave();
    return read.ok && content.maps.has(read.value.mapId) ? read.value.mapId : null;
  })();
  const bootRegion = pendingBoot?.mapId !== undefined && content.maps.has(pendingBoot.mapId) ? pendingBoot.mapId : (savedRegion ?? config.newGame.startingMapId);
  driving.start(config.newGame.startingVehicleId, bootRegion);

  // Drawn in software every sample costs a pixel: no smoothing of the canvas's edges there.
  const renderHost = new RenderHost(canvas, { ...config.rendering, antialias: config.rendering.antialias && !isSoftwareRenderer(device.gpu) });
  // The views add themselves to the scene for the page's lifetime. The pre-lit ground follows the weather's light.
  const prelit = new PrelitMaterials();
  // Broken cloud's shadows drift over the land, on the pre-lit ground and the lit things alike; not drawn in software,
  // where every pixel's texture read counts.
  const cloudShadows = new CloudShadows();
  const castShadows = config.rendering.shadowMapSize > 0;
  // Drawn in software (no GPU), every pixel is dear: coarser shadows, half the plants and clouds, a plainer ground.
  const software = renderHost.softwareRendering;
  // An entry GPU (a Galaxy J7 Prime's Mali-T830, a PowerVR GE8320, an Adreno 506: half an entry Mali-G52's drawing
  // or less) on the low preset draws the plainer world too: half the plants and clouds, the grass read once, no clouds'
  // shadows or mist on the land, the forests' far crowns nearer, the scenery's props and the people fewer. Its
  // lamps still light the night.
  const plainer = software || (config.rendering.quality === 'low' && device.gpu !== undefined && isEntryGpu(device.gpu));
  // A phone's GPU gets the shaders a few at a time (RenderHost.precompileGradually): all at once, a weak one stays
  // busy so long that Android reports the game not responding.
  const gradualCompile = device.mobile && !software;
  // The night's lamps (the truck's and the traffic's headlights, the street lamps) light the world through its
  // materials' shaders (lightScene, at the end of boot). Drawn in software, the lamps' code costs every frame about
  // a fifth of its time even by day, when the shaders skip it: there they light nothing, unless ?lamps=1 asks.
  const lampLighting = new LampLighting(software ? SOFTWARE_LAMP_LIGHTS : LAMP_LIGHTS[config.rendering.quality]);
  const lampLight = requestedLampLight(query) ?? !software;
  // The seasons on the land: the grass, the broadleaf trees, the verges' flowers, the fields, the hills and the snow.
  const seasonShading = new SeasonShading(season.season);
  /** The garage's pictures of the designs, in a colour: drawn once each, kept. */
  const liveryPictures = new Map<string, string>();
  const liveryPicture = (pattern: LiveryPattern, color: number): string => {
    const key = `${pattern}:${color}`;
    let url = liveryPictures.get(key);
    if (url === undefined) {
      url = pixelImageUrl(document, liveryThumbnail([(color >> 16) & 255, (color >> 8) & 255, color & 255], pattern));
      liveryPictures.set(key, url);
    }
    return url;
  };
  /** Now and then on a clear night, a shooting star where the camera looks. */
  const shootingStars = new ShootingStars(renderHost.scene);
  shootingStars.fallOften = shownWonder === 'meteors';
  const environment = new EnvironmentView(renderHost.scene, {
    hdr: renderHost.postProcessing,
    shadowMapSize: software ? Math.min(SOFTWARE_SHADOW_MAP_SIZE, config.rendering.shadowMapSize) : config.rendering.shadowMapSize,
    cloudShare: plainer ? PLAINER_CLOUD_SHARE : 1,
    seasons: seasonShading,
    // The ranges round the region stand still in the world, coming down to the sea where its coast meets the edges.
    mountains: { halfSizeMeters: driving.world.halfSizeMeters, coastX: coastAtEdges(driving.world) },
  });
  /**
   * Shades what is in the scene so far, each material once: the clouds' shadows and the morning mist on the land (not
   * in the plainer world, where every pixel's instructions count: the sky and its hills still show the mist), the
   * lamps' light on everything, and the seasons. Before its shaders compile.
   */
  const shadeScene = (): void => {
    if (!plainer) {
      cloudShadows.shadeScene(renderHost.scene, prelit);
      environment.mist.shadeScene(renderHost.scene);
    }
    if (lampLight) {
      lampLighting.lightScene(renderHost.scene, prelit);
    }
    seasonShading.shadeScene(renderHost.scene);
  };
  const track = new TrackView(renderHost.scene, driving.world, {
    anisotropy: renderHost.anisotropy,
    prelit,
    sky: environment.sky,
    groundDetail: !plainer,
    seasons: seasonShading,
    treeDetailMeters: plainer ? PLAINER_TREE_DETAIL_METERS : undefined,
  });
  const depots = new DepotView(renderHost.scene, driving.world.depots, { anisotropy: renderHost.anisotropy, prelit });
  // The company's head office: its buildings rise as the facilities are built (showHeadOffice, below).
  const headOfficeSite = driving.world.headOffice;
  const headOffice =
    headOfficeSite === null
      ? null
      : new HeadOfficeView(renderHost.scene, headOfficeSite, driving.world.terrain.heightAt(headOfficeSite.x, headOfficeSite.z));
  new RestAreaView(renderHost.scene, driving.world, { anisotropy: renderHost.anisotropy, prelit });
  // The places to visit: a diner, a truck wash and a lookout beside the roads, drawn only near one.
  const placesView = new PlacesView(renderHost.scene, driving.world, { prelit });
  const lampGlows = config.rendering.lampGlows;
  // What the truck knocks over leaves its place and tumbles about with the debris (CrashService): the views know
  // each thing's circle in the world (the same in every drive of the map) and draw it lying about.
  const debrisCapacity = config.crashes.enabled ? config.crashes.maxDebris : 0;
  const circlesOf = (things: readonly object[]): number[] => things.map((thing) => driving.world.circleIndexOf(thing));
  // The sun's shadows fall only round the truck: of the lamps, grazers and traffic spread over the whole map, only
  // those that can cast there are drawn into the shadow map (ShadowSubset).
  const streetLamps = new StreetLampView(renderHost.scene, driving.world.streetLamps, {
    lampGlows,
    castShadows,
    shadowReach: environment,
    circles: circlesOf(driving.world.streetLamps),
    debrisCapacity,
    reachMeters: plainer ? PLAINER_LAMP_POST_METERS : undefined,
  });
  lampLighting.setStreetLamps(streetLamps.lampLights());
  lampLighting.setStreetLampsDark(streetLamps.dark);
  // Wet roads mirror the lamps: a streak of light under each, as far as the eye sees them. Not where they light
  // nothing (?lamps=0, software), nor on the low preset.
  const mirroredLamps = lampLight ? MIRRORED_LAMPS[config.rendering.quality] : 0;
  const wetReflections = mirroredLamps > 0 ? new WetReflections(renderHost.scene, mirroredLamps) : null;
  wetReflections?.setStreetLamps(streetLamps.lampLights());
  wetReflections?.setStreetLampsDark(streetLamps.dark);
  const farmland = new FarmlandView(renderHost.scene, driving.world.fields, driving.world.hayBales, {
    anisotropy: renderHost.anisotropy,
    prelit,
    seasons: seasonShading,
    baleCircles: circlesOf(driving.world.hayBales),
    debrisCapacity,
  });
  // What stands on the ground stands at its height (a map's hills; 0 everywhere on a flat map).
  const groundHeight = (x: number, z: number): number => driving.world.terrain.heightAt(x, z);
  const windTurbines = new WindTurbineView(renderHost.scene, driving.world.windTurbines, { lampGlows, ground: groundHeight });
  const pedestrians = new PedestrianView(
    renderHost.scene,
    driving.world.roads,
    driving.world.sidewalks,
    driving.world.streetFurniture,
    { capacity: plainer ? Math.min(PLAINER_PEDESTRIANS, PEDESTRIANS[config.rendering.quality]) : PEDESTRIANS[config.rendering.quality] },
  );
  const roadside = new RoadsideView(renderHost.scene, driving.world, {
    density: config.rendering.vegetationDensity * (plainer ? PLAINER_VEGETATION_SHARE : 1),
    prelit,
    seasons: seasonShading,
  });
  // The GPU compiles the shaders of the land, the roads, the buildings, the trees, the lamps and the fields while the
  // rest of the world is built: a phone takes seconds over them, which would otherwise all come at the end of the boot.
  shadeScene();
  if (!gradualCompile) {
    renderHost.precompile();
  }
  const roadFurniture = new RoadFurnitureView(renderHost.scene, driving.world, { sky: environment.sky, castShadows });
  // The decks the roads are carried on (overpasses, viaducts) and the suspension bridges: none on a map without them.
  new DeckView(renderHost.scene, driving.world);
  const suspensionBridges = new SuspensionBridgeView(renderHost.scene, driving.world, lampGlows);
  // At night the towns glow on the horizon, over their depots.
  environment.setTowns(driving.world.depots.map((depot) => depot.yard));
  // The countryside's power lines, walls, rocks and herds, and the towns' pavements, benches, shelters and signs.
  const scenery = new SceneryView(renderHost.scene, driving.world, {
    castShadows,
    shadowReach: environment,
    anisotropy: renderHost.anisotropy,
    debrisCapacity,
    reachMeters: plainer ? PLAINER_SCENERY_METERS : undefined,
  });
  // The sea mirrors the sky, so it follows the weather with it.
  const coast = driving.world.sea;
  const seaView =
    coast === null
      ? null
      : new SeaView(renderHost.scene, coast, driving.world.halfSizeMeters, environment.sky, {
          anisotropy: renderHost.anisotropy,
          prelit,
          rivers: driving.world.rivers,
        });
  // The rivers in their channels, under the bridges that carry the roads over them.
  const riverView =
    driving.world.rivers.length === 0
      ? null
      : new RiverView(renderHost.scene, driving.world, {
          sky: environment.sky,
          bankMaterial: track.createGroundMaterial(),
          groundSizeMeters: track.groundSizeMeters,
        });
  // The towns' parks: lawns, paths, hedges and fountains (their trees, benches, bins and lamps are drawn with the rest).
  const parkView =
    driving.world.parks.length === 0
      ? null
      : new ParkView(renderHost.scene, driving.world.parks, {
          sky: environment.sky,
          lawnMaterial: track.createGroundMaterial(),
          groundSizeMeters: track.groundSizeMeters,
          anisotropy: renderHost.anisotropy,
          prelit,
        });
  const harbour =
    coast === null
      ? null
      : new HarbourView(renderHost.scene, coast, { anisotropy: renderHost.anisotropy, prelit, lampGlows });
  const birds = new BirdsView(renderHost.scene, driving.world, prelit);
  // The region's happenings: a fire, a chase, fireworks; and planes, a helicopter and a ship passing by.
  const cityLife = new CityLifeView(renderHost.scene, coast, driving.world.halfSizeMeters, prelit);
  // The road's events: the speed cameras, the day's road works, a stranded car.
  const roadEventsView = new RoadEventsView(renderHost.scene);
  // A hitchhiker waiting by the road (HitchhikerService).
  const hitchhikerView = new HitchhikerView(renderHost.scene);
  // Its cameras now, not on the first frame: in the scene before it is shaded and its shaders compiled.
  roadEventsView.setWorld(driving.world);
  // Tractors at work in the fields, by day, out of the rain and the winter.
  const tractors = new FieldWorkView(renderHost.scene, driving.world.fields, driving.world.fieldWork, castShadows);
  const citySigns = new CitySignView(renderHost.scene, driving.world.citySigns, (cityId) => strings.cityName(cityId), {
    anisotropy: renderHost.anisotropy,
    ground: groundHeight,
  });
  const signBoards = new SignBoardView(
    renderHost.scene,
    driving.world.directionBoards,
    (row) => (row.placeKind === 'city' ? strings.cityName(row.placeId) : strings.villageName(row.placeId)),
    { anisotropy: renderHost.anisotropy, ground: groundHeight },
  );
  const trafficView = new TrafficView(renderHost.scene, content.trafficVehicles.all, config.traffic.maxVehicles, {
    lampGlows,
    castShadows,
    shadowReach: environment,
    sky: environment.sky,
    wrecks: debrisCapacity,
  });
  // The traffic lights where the region's streets cross (Metropol's), lit by the traffic's time.
  const signalHeads = traffic.signalsOf(driving.world)?.heads ?? [];
  const trafficSignals = signalHeads.length > 0 ? new TrafficSignalView(renderHost.scene, signalHeads) : null;
  /** What carries lamps for a wet road to mirror: the truck (set every frame: it changes in the garage) and the traffic. */
  const mirroredSources: (MirroredLamps | null)[] = [null, trafficView];
  const gpsRoute = new GpsRouteView(renderHost.scene, navigation);
  gpsRoute.terrain = driving.world.terrain;
  const rain = new RainView(renderHost.scene, config.rendering.rainDensity, lampLight ? lampLighting.uniforms : null);
  const snowfall = new SnowView(renderHost.scene, config.rendering.rainDensity, lampLight ? lampLighting.uniforms : null);
  // Lightning in a storm: the flash lights the sky and the world, a bolt shows toward near strikes, thunder follows.
  const storm = new Thunderstorm();
  const lightning = new LightningView(renderHost.scene);
  const truckEffects = new TruckEffects(renderHost.scene, config.rendering.particleDensity, prelit);
  // What flies off in a crash: bits, sparks and dust; a big one is seen in slow motion.
  const crashEffects = new CrashEffects(renderHost.scene, config.rendering.particleDensity, prelit);
  const slowMotion = new SlowMotion();
  // The indicators: the stalk (Q and E, the dashboard's arrows) and the hazard switch (X, its button). They flash on
  // the truck and on the dashboard, the relay ticking; a drive starts with them off.
  const turnSignals = new TurnSignalService();
  /** Whether the indicators were lit at the last frame: the relay ticks as they come on and go off. */
  let relayLit = false;
  /**
   * Seconds the gas has been pressed against the parking brake, the truck going nowhere, and since the player was
   * last told so: after a moment it says to release it, at most every PARKING_BRAKE_HINT_EVERY_SECONDS.
   */
  let gasAgainstParkingBrakeSeconds = 0;
  let sinceParkingBrakeHintSeconds = Number.POSITIVE_INFINITY;
  const effectsState = createTruckEffectsState();
  // Drawn in software, fewer pixels are the only speed to be had (RenderHost sets no floor there): down to 60%.
  const adaptiveResolution = new AdaptiveResolution(
    isSoftwareRenderer(renderHost.gpu) ? Math.min(SOFTWARE_MIN_RESOLUTION_SCALE, config.rendering.minResolutionScale) : config.rendering.minResolutionScale,
  );
  // A phone that cannot keep up with its screen shows its frames evenly, at its rate halved (or a third…): an even 30
  // on a 60 Hz screen judders less than 40 to 50 shown one for one beat and the next for two, and runs cooler.
  const framePacing = new FramePacing();
  /** Vehicles on the road, as last written to the page (e2e tests read it). */
  let shownTraffic = -1;
  /** Company trucks in the traffic, as last written to the page (e2e tests read it). */
  let shownCompanyTrucks = -1;
  /** Whether sound plays, as last written to the page (e2e tests read it). */
  let shownSound = '';
  /** The time of day's look (day, dawn, dusk, night) and the clock's minute, as last shown. */
  let shownDaylight = '';
  let shownClockMinute = -1;
  /** Whether the morning mist lies thick, as last shown ('' before the first frame). */
  let shownMist = '';
  /** Seconds since the clock's time was last kept in the settings (keepClock). */
  let sinceClockKept = 0;
  let sinceHqTick = 0;
  // Rebuilt whenever the player drives another truck (showActiveTruck).
  let truck = new TruckView(renderHost.scene, driving.definition, { lampGlows, castShadows, sky: environment.sky, light: environment.light });
  const cameraRig = new CameraRig(renderHost.camera, driving.definition.body, driving.definition.trailer ?? null);
  // A street race's cars: the player's while it is driven, and the club's rivals (RaceService).
  const raceCars = new RaceCarsView(renderHost.scene, RACE_CAR.body, RACE_CAR.factoryColor);
  // A coach line's coach while it is driven, and the beacon over its next stop (CoachLineService).
  const coachView = new CoachView(renderHost.scene, COACH.body, COACH.factoryColor, config.coachLines.stopRadiusMeters);
  /** The driver on foot, out of the truck (OnFootService). */
  const driverFigure = new DriverFigureView(renderHost.scene);
  cameraRig.currentMode = settings.camera;
  // Dragging across the road looks round, within what the current camera allows.
  const lookAround = new LookAround(canvas, () => cameraRig.lookLimits);

  /** The simulation stands still while a menu or the result is open over the road. */
  let paused = false;
  /** The truck was moving when the company panel opened: traffic and weather hold still with it until it closes. */
  let worldHeld = false;
  const isDriving = (): boolean => gameState.current === 'driving';
  /** On the road: in the game with no company panel over it. */
  const onRoad = (): boolean => isDriving() && !hq.isOpen;

  const ui = document.body;
  /**
   * The camera in use, shown: the cab's inside from the driver's seat (and no rain falling inside it), the rear
   * camera's picture mirrored.
   */
  const showCamera = (drivingNow: boolean): void => {
    const mode = cameraRig.shownMode;
    // On foot the camera follows the driver outside, whatever the camera picked for the drive.
    const inCab = drivingNow && mode === 'cabin' && !onFoot.active;
    truck.setCabinView(inCab);
    rain.setClearance(inCab ? CAB_RAIN_CLEARANCE_METERS : 0);
    snowfall.setClearance(inCab ? CAB_RAIN_CLEARANCE_METERS : 0);
    renderHost.mirrored = drivingNow && mode === 'rear' && !onFoot.active;
    root.dataset.camera = mode;
  };
  /** The camera button (or C): the next camera, named for a moment, and kept for next time. */
  const toggleCamera = (): void => {
    if (isDriving() && !paused && !hq.isOpen) {
      const mode = cameraRig.toggleMode();
      lookAround.reset();
      showCamera(true);
      settings = { ...settings, camera: mode };
      saveSettings(storage, settings);
      toasts.show(strings.t(`camera.${mode}`), 'info');
    }
  };
  // The page is going (a new language or graphics setting starts the game again): what it was loading is cut off,
  // which is no fault to report.
  let leavingPage = false;
  window.addEventListener('beforeunload', () => {
    leavingPage = true;
  });
  // Sound starts at the page's first touch (browsers allow it only then) and follows the truck every frame.
  const audio = new GameAudio(
    () => (typeof AudioContext === 'undefined' ? null : new AudioContext()),
    settings.sound,
    (context) =>
      loadEngineLoops(context).catch((error: unknown) => {
        if (!leavingPage) {
          logger.warn('The engine sound did not load: the truck runs silent.', error);
        }
        return [];
      }),
  );
  // A touch screen's phone buzzes as hard as a blow jolts the view, unless the player switched it off (Settings).
  const canVibrate = navigator.maxTouchPoints > 0 && typeof navigator.vibrate === 'function';
  const haptics = new Haptics(navigator);
  haptics.enabled = canVibrate && settings.vibration;
  // The screen stays on while the truck is driven: steering by tilting the phone touches nothing.
  const screenWake = new ScreenWake(navigator);
  const soundState = createSoundState();
  // The horn sounds; on the road it also hurries the traffic ahead and startles what is near (HornService).
  const honk = (pressed: boolean): void => {
    audio.setHorn(pressed);
    horn.press(pressed && onRoad() && !paused);
  };
  const signal = (side: 'left' | 'right'): void => {
    if (onRoad() && !paused) {
      turnSignals.toggle(side);
    }
  };
  const hazards = (): void => {
    if (onRoad() && !paused) {
      turnSignals.toggleHazard();
    }
  };
  // The brakes' switches: the parking brake (its air heard) and the engine brake (the player's choice, kept).
  const parkingBrake = (): void => {
    if (onRoad() && !paused) {
      const applied = !driving.parkingBrake;
      driving.setParkingBrake(applied);
      audio.parkingBrake(applied);
    }
  };
  const engineBrake = (): void => {
    if (onRoad() && !paused) {
      const on = !driving.engineBrake;
      driving.setEngineBrake(on);
      settings = { ...settings, engineBrake: on };
      saveSettings(storage, settings);
      toasts.show(strings.t(on ? 'toast.engineBrakeOn' : 'toast.engineBrakeOff'), 'info');
    }
  };
  // Steering by turning the phone reads the motion sensor while it is the picked way of steering (applySteering).
  const tilt = new TiltInput(window, settings.tiltSensitivity, (status) => showTilt(status));
  const touch = new TouchControls(ui, {
    onToggleCamera: toggleCamera,
    onHorn: honk,
    onSignal: signal,
    onHazards: hazards,
    onParkingBrake: parkingBrake,
    onEngineBrake: engineBrake,
    onTilt: () => {
      tilt.unlock();
      tilt.recenter();
    },
  });
  touch.size = settings.controlSize;
  // Auto-drive's switch on the sign, and the cab tablet's while it drives (toggleAutoDrive and the tablet, below).
  const hud = new MissionHud(ui, strings, missions, navigation, driving, rivals, {
    get available() {
      return autoDrive.available;
    },
    get engaged() {
      return autoDrive.engaged;
    },
    onToggle: () => toggleAutoDrive(),
    onTablet: () => (tablet.isOpen ? tablet.close() : tablet.open()),
  });
  // The 2D maps: the region drawn once into paths, the minimap on the road and the full map (openMap, below).
  // The region driven, and the others across the water where they lie in the one world, with the ferry crossings.
  const mapSketch = sketchWorld(driving.world, content.maps.all);
  const mapPainter = new MapPainter(mapSketch, { driving, navigation, missions, fleet, rivals, companyTraffic, company }, strings, document);
  const minimap = new Minimap(ui, strings, mapPainter, driving, () => openMap());
  const toasts = new Toasts(ui);

  // From the result: the next contract, or back on the road; an ad between contracts first, when one is due.
  const result = new ResultDialog(ui, strings, (choice) => {
    // An ad between contracts when one is due, then a rating asked for when one is (a few deliveries in good order).
    void monetization.betweenContracts().then(() => {
      void review.askIfDue();
      paused = false;
      showHud();
      if (choice === 'jobs') {
        openPanel('jobs');
      } else {
        offerDailyReward();
      }
    });
  }, { star: (index, lit) => audio.star(index, lit) });
  // The company's goals, from the company panel: a badge there counts the rewards waiting.
  const goalsShown = () =>
    achievements.list().map((goal) => ({
      id: goal.definition.id,
      metric: goal.definition.metric,
      target: goal.definition.target,
      progress: goal.progress,
      reached: goal.reached,
      claimed: goal.claimed,
      reward: strings.money(goal.definition.reward),
    }));
  /** The career's record as the goals dialog's second tab shows it. */
  const careerShown = (): CareerShown => {
    const measured = achievements.measured;
    return {
      records: career.records,
      distanceMeters: session.distanceDrivenMeters,
      deliveries: company.stats.deliveriesCompleted,
      failed: company.stats.deliveriesFailed,
      earned: company.stats.creditsEarned,
      perfect: measured.perfectDeliveries,
      bestStreak: measured.perfectStreak,
      tendersWon: measured.tendersWon,
      cratesOpened: measured.cratesOpened,
      skyWonders: measured.skyWonders,
    };
  };
  /** The Road Pass as the goals dialog's third tab shows it. */
  const passShown = (): RoadPassShown => ({
    season: roadPass.currentSeason,
    endsInMs: roadPass.endsInMs,
    points: roadPass.seasonPoints,
    pointsPerTier: config.roadPass.pointsPerTier,
    tierReached: roadPass.tierReached,
    tiers: roadPass.tiers(),
    plus: roadPass.plus,
    plusForSale: monetization.storeEnabled && !roadPass.plus,
    paintColor: (paintId) => content.paints.get(paintId).color,
  });
  const goalsDialog = new AchievementsDialog(ui, strings, {
    onClaim: (achievementId) => {
      if (achievements.claim(achievementId).ok) {
        audio.chime();
        goalsDialog.showClaimed(achievementId);
      }
    },
    onClaimFree: (tier) => {
      const claimed = roadPass.claimFree(tier);
      if (claimed.ok) {
        audio.chime();
        toasts.show(strings.t('toast.passClaimed', { reward: passRewardText(strings, claimed.value) }), 'success');
        goalsDialog.showPass(passShown());
      }
    },
    onClaimPremium: (tier) => {
      const claimed = roadPass.claimPremium(tier);
      if (claimed.ok) {
        audio.chime();
        toasts.show(strings.t('toast.passClaimed', { reward: strings.t(`paint.${claimed.value.id}.name`) }), 'success');
        goalsDialog.showPass(passShown());
      }
    },
    onGetPlus: () => {
      goalsDialog.close();
      openShop();
    },
    onClose: () => goalsDialog.close(),
  });
  /** The rewards waiting: the goals' and the Road Pass's, on the cup in the panel's header. */
  const showGoalsWaiting = (): void => {
    hq.goalsWaiting = achievements.claimable + roadPass.claimable;
  };
  events.on('RoadPassTierReached', ({ tier }) => {
    toasts.show(strings.t('toast.passTier', { tier: strings.number(tier) }), 'success');
    showGoalsWaiting();
  });
  events.on('RoadPassClaimed', showGoalsWaiting);
  events.on('PurchasesChanged', () => {
    showGoalsWaiting();
    if (goalsDialog.isOpen) {
      goalsDialog.showPass(passShown());
    }
  });
  events.on('AchievementReached', ({ achievementId }) => {
    const goal = content.achievements.get(achievementId);
    toasts.show(
      strings.t('toast.achievementReached', { goal: strings.t(`achievement.metric.${goal.metric}`), target: strings.number(goal.target) }),
      'success',
    );
    // A pack's design that the goal earns (LiveryDefinition.earnedBy): the company's now, pack or not.
    for (const livery of content.liveries.all) {
      if (livery.earnedBy === achievementId && livery.pack !== undefined && !monetization.owns(livery.pack)) {
        toasts.show(strings.t('toast.liveryEarned', { design: strings.t(`livery.${livery.id}.name`) }), 'success');
      }
    }
    showGoalsWaiting();
  });
  events.on('AchievementClaimed', showGoalsWaiting);
  // The sky's wonders, pointed out as they come into view.
  events.on('SkyWonderSighted', ({ kind }) => toasts.show(strings.t(`toast.sky.${kind}`), 'success'));
  // Breaking news: something is happening near the truck.
  events.on('NewsPublished', ({ item }) => {
    if (item.breaking && isDriving()) {
      toasts.show(`${strings.t('news.breaking')}: ${newsText(strings, item, company.companyName)}`, 'info');
    }
    root.dataset.news = String(item.id);
    // The job board's headline line follows the news (the rivals page follows it by itself; other pages, a text
    // being typed among them, are left alone).
    if (hq.isOpen && hq.currentTab === 'jobs') {
      refreshHq();
    }
  });
  events.on('CityIncidentStarted', ({ kind }) => (root.dataset.cityIncident = kind));
  events.on('CityIncidentEnded', () => delete root.dataset.cityIncident);
  events.on('GameStateChanged', ({ previous, current }) => {
    if (previous === 'mainMenu' && current === 'driving') {
      delete root.dataset.cityIncident; // A new company's: the last one's incident is gone (CityIncidentService).
    }
    if (current !== 'driving') {
      autoDrive.disengage('switchedOff'); // Off the road: nobody drives.
      race.quit(); // Nor races: the truck is driven again.
      coachLines.quit(); // Nor coach lines.
    }
  });
  // The crates, over the company panel or the result: earned for perfect streaks, levels, the daily reward, the day's
  // quests, every few hours free, and for a rewarded ad the player asks for. Also the quests and the supplies.
  const cratesShown = (): CratesShown => ({
    counts: { bronze: crates.count('bronze'), silver: crates.count('silver'), gold: crates.count('gold') },
    paintsGot: strings.t('crates.paintsGot', crates.paintsGot),
    freeReadyAtMs: crates.freeCrate.readyAtMs,
    ad: monetization.adCrateOffer,
    quests: quests.quests.map((quest) => ({
      id: quest.definition.id,
      metric: quest.definition.metric,
      target: quest.definition.target,
      progress: quest.progress,
      done: quest.done,
      claimed: quest.claimed,
      crate: quest.definition.crate,
    })),
    bonus: quests.bonus,
    supplies: {
      parts: supplies.parts,
      partValue: strings.money(config.crates.partCredits),
      boosters: {
        pay_boost: supplies.count('pay_boost'),
        xp_boost: supplies.count('xp_boost'),
        free_refuel: supplies.count('free_refuel'),
        free_repair: supplies.count('free_repair'),
      },
      payLeft: supplies.payBoostLeft,
      xpLeft: supplies.xpBoostLeft,
      payShare: strings.percent(config.crates.boosters.payShare),
      boostDeliveries: config.crates.boosters.payDeliveries,
    },
  });
  const crateDialog = new CrateDialog(
    ui,
    strings,
    {
      onOpen: (tier) => {
        const opened = crates.open(tier);
        if (!opened.ok) {
          return null;
        }
        const paint = opened.value.paintId === null ? null : content.paints.get(opened.value.paintId);
        const livery = opened.value.liveryId === null ? null : content.liveries.get(opened.value.liveryId);
        const truckColor = garage.activeTruck.paint?.color ?? garage.activeTruck.definition.factoryColor;
        return {
          credits: strings.money(opened.value.credits),
          paint:
            paint === null || paint.crate === undefined
              ? null
              : { name: strings.t(`paint.${paint.id}.name`), color: paint.color, rarity: paint.crate },
          livery:
            livery === null || livery.crate === undefined
              ? null
              : { name: strings.t(`livery.${livery.id}.name`), picture: liveryPicture(livery.pattern, truckColor), rarity: livery.crate },
          parts: opened.value.parts,
          booster: opened.value.booster,
        };
      },
      onClose: () => {
        crateDialog.close();
        celebrateLevel(); // Another level's reward may still wait.
      },
      onClaimFree: () => {
        if (crates.claimFreeCrate().ok) {
          audio.chime();
        }
      },
      onAdCrate: () => {
        void monetization.claimAdCrate().then((claimed) => {
          if (claimed.ok) {
            audio.chime();
          } else {
            boostFailed(claimed.error);
          }
          showCratesWaiting();
        });
      },
      onClaimQuest: (questId) => {
        if (quests.claim(questId).ok) {
          audio.chime();
        }
      },
      onClaimBonus: () => {
        if (quests.claimBonus().ok) {
          audio.chime();
        }
      },
      onStartBooster: (kind) => {
        if (supplies.start(kind).ok) {
          audio.chime();
          toasts.show(strings.t(`toast.boosterStarted.${kind}`), 'success');
        }
      },
      onShake: (step) => audio.crateShake(step),
      onBurst: (rarity) => audio.crateBurst(rarity),
    },
    () => clock.now(),
  );
  const openCrates = (tier?: CrateTier, page?: CratePage): void => crateDialog.show(cratesShown(), page, tier);
  /** What waits on the crates' button: crates to open, quests' crates to collect, the free crate. */
  const showCratesWaiting = (): void => {
    hq.cratesWaiting = crates.total + quests.claimable + (crates.freeCrate.ready ? 1 : 0);
    if (crateDialog.isOpen) {
      crateDialog.update(cratesShown());
    }
  };
  events.on('CrateEarned', ({ tier, source }) => {
    showCratesWaiting();
    // A streak's crate shows on the result, a level's on its celebration, the dialog's own there: the daily reward's
    // needs a word.
    if (source === 'dailyStreak' || source === 'daily') {
      toasts.show(strings.t('toast.crateEarned', { crate: strings.t(`crate.name.${tier}`) }), 'success');
    }
  });
  events.on('CrateOpened', () => {
    showCratesWaiting();
    refreshHq(); // A crate colour now on the garage's swatches.
  });
  events.on('SuppliesChanged', () => {
    showCratesWaiting();
    refreshHq(); // Parts off the upgrades' prices, tokens at the pump.
  });
  events.on('QuestsChanged', showCratesWaiting);
  events.on('QuestCompleted', ({ questId }) => {
    const quest = content.quests.get(questId);
    toasts.show(
      strings.t('toast.questDone', {
        quest: strings.t(`quest.metric.${quest.metric}`, { target: strings.number(quest.target) }),
      }),
      'success',
    );
  });
  // A new company level, celebrated where the player is not driving: over the result, or the company panel. Its
  // reward waits until collected there; one level at a time.
  const levelUpDialog = new LevelUpDialog(ui, strings, {
    onCollect: () => {
      if (!levelRewards.collect().ok) {
        return false;
      }
      audio.chime();
      return true;
    },
    onOpenCrate: (tier) => openCrates(tier),
    onClose: () => celebrateLevel(),
  });
  let levelTimer: ReturnType<typeof setTimeout> | null = null;
  /** The level last celebrated: one closed without collecting it waits for the panel again. */
  let celebratedLevel: number | null = null;
  const celebrateLevel = (): void => {
    const level = levelRewards.waitingLevel;
    if (level === null || levelUpDialog.isOpen || crateDialog.isOpen || !(result.isOpen || hq.isOpen)) {
      return;
    }
    celebratedLevel = level;
    const reward = levelRewards.rewardFor(level);
    levelUpDialog.open({
      level,
      name: strings.t(`company.levelName.${level}`),
      credits: strings.money(reward.credits),
      crate: reward.crate,
      unlocks: levelUnlocks(content, level),
    });
    audio.fanfare();
  };
  /** Celebrates the level after `delayMs` (the result's stars first), if the result or the panel is still open. */
  const celebrateLevelSoon = (delayMs: number): void => {
    if (levelTimer !== null) {
      clearTimeout(levelTimer);
    }
    levelTimer = setTimeout(() => {
      levelTimer = null;
      celebrateLevel();
    }, delayMs);
  };
  // The daily reward: offered as the day's first drive starts, and in the first session once the first contract is
  // delivered (back on the road, or the company panel closed), the truck waiting until it is collected. Left for later,
  // it waits until the game is started again.
  let dailyLeft = false;
  const dailyDialog = new DailyRewardDialog(ui, strings, {
    onClaim: () => {
      const claimed = dailyReward.claim();
      if (claimed.ok) {
        audio.chime();
        const tomorrow = dailyReward.tomorrow;
        dailyDialog.showClaimed(strings.money(claimed.value), tomorrow.day, strings.money(tomorrow.credits), reminders.askDue);
      } else {
        closeDailyReward();
      }
    },
    onClose: () => closeDailyReward(),
    onRemind: () => {
      void reminders.ask().then((coming) => {
        settingsDialog.showReminders(reminders.on);
        toastReminders(coming);
      });
    },
  });
  /** Says whether the reminders asked for will come, or that the phone's settings hold them back. */
  const toastReminders = (coming: boolean): void => {
    toasts.show(strings.t(coming ? 'toast.remindersOn' : storeText('toast.remindersBlocked')), coming ? 'success' : 'warning');
  };
  const offerDailyReward = (): void => {
    const offer = dailyReward.offer;
    if (!offer.claimable || dailyLeft || !pastFirstDelivery(tutorial.step) || dailyDialog.isOpen || result.isOpen || paused) {
      return;
    }
    paused = true;
    pauseMenu.buttonVisible = false;
    dailyDialog.open({ day: offer.day, streak: offer.streak, amounts: offer.credits.map((credits) => strings.money(credits)) });
  };
  const closeDailyReward = (): void => {
    dailyLeft = true;
    dailyDialog.close();
    paused = false;
    showHud();
  };
  /** Why a rewarded boost gave nothing. */
  const boostFailed = (error: BoostError): void => {
    toasts.show(strings.t(error === 'skipped' ? 'ads.skipped' : error === 'used' ? 'ads.used' : 'ads.unavailable'), 'warning');
  };
  const isBoostError = (error: string): error is BoostError => error === 'skipped' || error === 'used' || error === 'unavailable';
  const refuel = (roadside: boolean): void => showRefuel(fuel.refuel(roadside));
  // Half price after a rewarded ad (none when ads are removed); then the panels show how many are left today.
  const refuelDiscounted = (): void => {
    void monetization.refuelWithAd().then((filled) => {
      showRefuel(filled);
      refreshHq();
    });
  };
  const showRefuel = (filled: Result<Refuelled, RefuelError | BoostError>): void => {
    if (filled.ok) {
      const liters = strings.t('format.liters', { value: Math.round(filled.value.liters) });
      toasts.show(
        filled.value.cost === 0
          ? strings.t('toast.emergencyFuel', { liters })
          : strings.t('toast.refuelled', { liters, cost: strings.money(filled.value.cost) }),
        'success',
      );
    } else if (filled.error === 'insufficientFunds') {
      toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
    } else if (filled.error === 'notAtServicePoint') {
      toasts.show(strings.t('hq.serviceAway'), 'warning');
    } else if (isBoostError(filled.error)) {
      boostFailed(filled.error);
    }
  };
  const repair = (): void => showRepair(damage.repair());
  const repairDiscounted = (): void => {
    void monetization.repairWithAd().then((repaired) => {
      showRepair(repaired);
      refreshHq();
    });
  };
  const showRepair = (repaired: Result<Credits, RepairError | BoostError>): void => {
    if (repaired.ok) {
      toasts.show(strings.t('toast.repaired', { cost: strings.money(repaired.value) }), 'success');
    } else if (repaired.error === 'insufficientFunds') {
      toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
    } else if (repaired.error === 'notAtServicePoint') {
      toasts.show(strings.t('hq.serviceAway'), 'warning');
    } else if (isBoostError(repaired.error)) {
      boostFailed(repaired.error);
    }
  };
  // Free with a crate's token (SupplyService): the same toasts, the service free.
  const refuelToken = (): void => {
    const filled = supplies.useFreeRefuel();
    if (filled.ok) {
      const liters = strings.t('format.liters', { value: Math.round(filled.value.liters) });
      toasts.show(strings.t('toast.tokenRefuelled', { liters }), 'success');
    } else if (filled.error !== 'none') {
      showRefuel(err(filled.error));
    }
    refreshHq();
  };
  const repairToken = (): void => {
    const repaired = supplies.useFreeRepair();
    if (repaired.ok) {
      toasts.show(strings.t('toast.tokenRepaired'), 'success');
    } else if (repaired.error !== 'none') {
      showRepair(err(repaired.error));
    }
    refreshHq();
  };
  /**
   * Crosses through `gate` with the company loaded (session.travel): the
   * crossing over the screen while the game starts again on the other side.
   * False, with a toast saying why, when it cannot.
   */
  const crossBy = (gate: GateDefinition): boolean => {
    const travelled = session.travel(gate.id);
    if (!travelled.ok) {
      const region = strings.t(`region.${gate.toMapId}.name`);
      const key = travelled.error === 'contractUnderWay' ? 'ferry.busy' : travelled.error === 'locked' ? 'ferry.locked' : 'ferry.failed';
      toasts.show(strings.t(key, { region, level: gate.requiredCompanyLevel ?? 1 }), 'warning');
      return false;
    }
    new FerryCrossing(document, strings, 'departing', strings.t(`region.${gate.toMapId}.name`));
    leavePendingBoot(tabStorage, { continueCompany: true, crossingTo: gate.toMapId });
    window.setTimeout(() => window.location.reload(), FERRY_BOARDING_MS);
    return true;
  };
  // The ferry terminals: the crossing to the other region (the game starts again there, the company carried on).
  const ferry = new FerryPanel(ui, strings, { driving, missions, company }, {
    onTravel: (gate) => {
      crossBy(gate);
    },
  });
  const restArea = new RestAreaPanel(
    ui,
    strings,
    { driving, fuel, damage, economy, discounts: monetization, supplies },
    {
      onRefuel: () => refuel(false),
      onRepair: repair,
      onRefuelDiscounted: refuelDiscounted,
      onRepairDiscounted: repairDiscounted,
      onRefuelToken: refuelToken,
      onRepairToken: repairToken,
    },
  );
  // The places to visit: the counter on a place's lot, the diner's Yard Jam and the truck wash's scrub. The drive
  // waits while one of those is open.
  const yardJam = new YardJamDialog(ui, strings);
  const truckWash = new TruckWashGame(ui, strings, () => performance.now(), Math.random);
  let pausedForPlace = false;
  const holdForPlace = (): void => {
    if (!paused) {
      paused = true;
      pausedForPlace = true;
    }
  };
  const releaseForPlace = (): void => {
    if (pausedForPlace) {
      pausedForPlace = false;
      paused = false;
    }
  };
  /** The day's yard, dealt once for the day (the deal takes a moment on a slow phone). */
  let dailyYard: { readonly day: number; readonly puzzle: YardJamPuzzle } | null = null;
  /** A yard: the day's at a diner, or one for fun; the drive waits unless auto-drive drives on (`hold` false). */
  const openYardJam = (daily: boolean, hold = true): void => {
    const day = places.puzzleDay;
    if (daily && dailyYard?.day !== day) {
      dailyYard = { day, puzzle: generateYardJam(day, { minMoves: config.places.puzzleMinMoves }) };
    }
    const puzzle =
      daily && dailyYard !== null
        ? dailyYard.puzzle
        : generateYardJam(Math.floor(Math.random() * 2 ** 31), { minMoves: config.places.puzzleMinMoves });
    if (hold) {
      holdForPlace();
    }
    yardJam.open(puzzle, {
      daily,
      onCleared: (moves) => {
        if (!daily) {
          return null;
        }
        const paid = places.solvePuzzle(day, moves);
        return paid.ok ? strings.t('puzzle.reward', { credits: strings.money(paid.value.credits), xp: paid.value.xp }) : null;
      },
      onAnother: () => openYardJam(false, hold),
      onClose: () => {
        yardJam.close();
        releaseForPlace();
      },
    });
  };
  const placePanel = new PlacePanel(
    ui,
    strings,
    places,
    { puzzleCredits: config.places.puzzleCredits, washCredits: config.places.washCredits },
    {
      onPuzzle: () => openYardJam(!places.puzzleSolvedToday),
      onWash: () => {
        holdForPlace();
        const paint = garage.activeTruck?.paint?.color ?? driving.definition.factoryColor;
        truckWash.open(`#${paint.toString(16).padStart(6, '0')}`, config.places.washSeconds, config.places.washCleanShare, {
          onFinished: (share) => {
            // The scrub cleans the truck itself by the share of it washed, tip or not.
            roadDirt.wash(share);
            const paid = places.finishWash(share);
            return paid.ok
              ? strings.t('wash.tip', { credits: strings.money(paid.value) })
              : roadDirt.level === 'clean'
                ? strings.t('wash.truckClean')
                : null;
          },
          onClose: () => {
            truckWash.close();
            releaseForPlace();
          },
        });
      },
      onPhoto: () => openPhoto(true),
      onRace: () => {
        const club = places.current;
        if (club === null) {
          return;
        }
        const started = race.start(club);
        if (!started.ok) {
          toasts.show(strings.t(`race.refused.${started.error}`), 'warning');
        }
      },
      onCoach: (kind) => {
        const station = places.current;
        if (station === null) {
          return;
        }
        const started = coachLines.start(station, kind);
        if (!started.ok) {
          toasts.show(strings.t(`coach.refused.${started.error}`), 'warning');
        }
      },
    },
    {
      get contractUnderWay() {
        return missions.active !== null;
      },
      // A club's races run to the town whose depot is nearest its finish.
      finishName: (club) => {
        const to = club.raceTo ?? club.lot;
        let nearest = driving.world.depots[0];
        for (const depot of driving.world.depots) {
          if (Math.hypot(depot.yard.x - to.x, depot.yard.z - to.z) < Math.hypot(nearest!.yard.x - to.x, nearest!.yard.z - to.z)) {
            nearest = depot;
          }
        }
        return nearest === undefined ? '' : strings.cityName(nearest.cityId);
      },
    },
    {
      lineOf: (station, kind) => {
        const line = coachLines.lineFrom(station, kind);
        if (line === null) {
          return null;
        }
        const last = line.stops[line.stops.length - 1]!;
        if (kind === 'charter') {
          // The fans' charter: a full coach to the stadium.
          return last.placeId === null
            ? null
            : { stops: coachLines.seats, town: strings.t(`place.name.${last.placeId}`), minutes: Math.ceil(last.dueSeconds / 60) };
        }
        // The intercity line ends in its last town; the city line goes round its own town (its first shelter's) and back.
        const town = kind === 'city' ? line.stops[1]!.cityId : last.cityId;
        return town === null
          ? null
          : {
              stops: kind === 'city' ? line.stops.length - 2 : line.stops.length - 1,
              town: strings.cityName(town),
              minutes: Math.ceil(last.dueSeconds / 60),
            };
      },
      get matchPhase() {
        return coachLines.matchPhase;
      },
      charterFrom: `${String(config.coachLines.charter.fromHour).padStart(2, '0')}:00`,
      kickOff: `${String(config.coachLines.charter.kickOffHour).padStart(2, '0')}:00`,
    },
  );
  // The street race over the road, and how it ended.
  const raceHud = new RaceHud(ui, strings, race, () => race.quit());
  const raceResult = new RaceResultDialog(ui, strings, () => raceResult.close());
  events.on('RaceStarted', () => {
    root.dataset.race = 'on';
    cameraRig.setBody(RACE_CAR.body, null);
  });
  events.on('RaceEnded', (result) => {
    root.dataset.race = 'off';
    cameraRig.setBody(driving.definition.body, driving.definition.trailer ?? null);
    // Given up by leaving the road (the main menu): nothing to show there.
    if (gameState.current === 'driving') {
      raceResult.open(result);
    }
  });
  // A run of a coach line over the road, and how it ended.
  const coachHud = new CoachHud(ui, strings, coachLines, () => navigation.distanceMeters, () => coachLines.quit());
  const coachResult = new CoachResultDialog(ui, strings, () => coachResult.close());
  events.on('CoachLineStarted', () => {
    root.dataset.coach = 'on';
    cameraRig.setBody(COACH.body, null);
    navigation.refresh();
  });
  events.on('CoachLineEnded', (result) => {
    root.dataset.coach = 'off';
    cameraRig.setBody(driving.definition.body, driving.definition.trailer ?? null);
    navigation.refresh();
    // Given up by leaving the road (the main menu): nothing to show there.
    if (gameState.current === 'driving') {
      coachResult.open(result);
    }
  });
  // The cab's tablet, while auto-drive drives: Memory, and Yard Jam for fun (the drive goes on under it).
  const tablet = new CabTablet(ui, strings, Math.random, {
    onYardJam: () => openYardJam(false, false),
    onClose: () => tablet.close(),
  });
  /** Auto-drive on or off (V, or its switch on the sign); a toast says why it will not. */
  /** Out of the truck standing still, or back in at the cab's door (Enter, or the HUD's button). */
  const stepOutOrIn = (): void => {
    if (!onRoad() || paused || otherVehicle()) {
      return;
    }
    if (onFoot.active) {
      const stepped = onFoot.stepIn();
      if (!stepped.ok) {
        toasts.show(strings.t('onFoot.tooFar'), 'info');
      }
      return;
    }
    if (autoDrive.engaged) {
      autoDrive.disengage('switchedOff');
    }
    const stepped = onFoot.stepOut();
    if (!stepped.ok) {
      toasts.show(strings.t(`onFoot.refused.${stepped.error}`), 'warning');
    }
  };
  const onFootButton = new OnFootButton(ui, strings, onFoot, stepOutOrIn);
  events.on('DriverSteppedOut', () => {
    root.dataset.onFoot = 'on';
    cameraRig.snap();
    lookAround.reset();
    showCamera(true);
    toasts.show(strings.t('onFoot.hint'), 'info');
  });
  events.on('DriverSteppedIn', () => {
    root.dataset.onFoot = 'off';
    cameraRig.snap();
    lookAround.reset();
    showCamera(isDriving());
  });
  const toggleAutoDrive = (): void => {
    if (autoDrive.engaged) {
      autoDrive.disengage('switchedOff');
      return;
    }
    const engaged = autoDrive.engage();
    if (!engaged.ok) {
      toasts.show(strings.t(`autodrive.refused.${engaged.error}`), 'warning');
    }
  };
  events.on('AutoDriveChanged', ({ engaged, reason }) => {
    root.dataset.autoDrive = engaged ? 'on' : 'off';
    if (engaged) {
      toasts.show(strings.t('autodrive.on'), 'info');
      return;
    }
    // The wheel is the driver's again: the tablet and a yard played on it are put away.
    tablet.close();
    if (yardJam.isOpen && !pausedForPlace) {
      yardJam.close();
    }
    if (reason !== null) {
      toasts.show(strings.t(`autodrive.off.${reason}`), reason === 'takeover' || reason === 'switchedOff' ? 'info' : 'warning');
    }
  });
  events.on('PlaceFound', ({ placeId, credits, xp }) => {
    toasts.show(strings.t('toast.placeFound', { place: strings.t(`place.name.${placeId}`), credits: strings.money(credits), xp }), 'success');
  });
  const rollover = new RolloverPanel(ui, strings, { onRecover: () => driving.recover() });
  // The road's events: a camera or road works ahead, under the minimap; a camera's flash over the screen.
  const roadAlert = new RoadAlert(ui, strings);
  const hitchChip = new HitchChip(ui, strings);
  const speedFlash = document.createElement('div');
  speedFlash.className = 'speed-flash';
  speedFlash.addEventListener('animationend', () => speedFlash.classList.remove('is-flashing'));
  ui.append(speedFlash);
  events.on('SpeedingCaught', ({ speedKmh, limitKmh, fine, warning, workZone }) => {
    audio.shutter();
    speedFlash.classList.remove('is-flashing');
    void speedFlash.offsetWidth; // Starts the flash over.
    speedFlash.classList.add('is-flashing');
    roadEventsView.flash(driving.vehicle.x, driving.vehicle.z);
    const caught = { speed: strings.number(speedKmh), limit: strings.number(limitKmh), fine: strings.money(fine) };
    toasts.show(
      strings.t(warning ? 'road.warning' : workZone ? 'road.fineWorks' : 'road.fine', caught),
      'warning',
    );
  });
  // A red light run: the camera's flash, and a warning the first time ever, then the fine.
  events.on('RedLightCaught', ({ fine, warning }) => {
    audio.shutter();
    speedFlash.classList.remove('is-flashing');
    void speedFlash.offsetWidth; // Starts the flash over.
    speedFlash.classList.add('is-flashing');
    toasts.show(strings.t(warning ? 'road.redLight.warning' : 'road.redLight.fine', { fine: strings.money(fine) }), 'warning');
  });
  events.on('StrandedDriverAppeared', () => toasts.show(strings.t('road.stranded'), 'info'));
  events.on('ConvoyStarted', () => toasts.show(strings.t('road.convoy'), 'info'));
  events.on('HitchhikerAppeared', () => toasts.show(strings.t('road.hitchhiker'), 'info'));
  events.on('HitchhikerPickedUp', ({ cityId, meters }) =>
    toasts.show(strings.t('road.hitchPickedUp', { city: strings.cityName(cityId), distance: strings.distance(Math.round(meters / 100) * 100) }), 'info'),
  );
  events.on('HitchhikerDroppedOff', ({ cityId, fare, xp }) => {
    audio.chime();
    toasts.show(strings.t('road.hitchPaid', { city: strings.cityName(cityId), fare: strings.money(fare), xp }), 'success');
  });
  events.on('ConvoyEnded', ({ riddenMeters, reward }) => {
    if (reward > 0) {
      audio.chime();
      toasts.show(strings.t('road.convoyPaid', { distance: strings.distance(riddenMeters), reward: strings.money(reward) }), 'success');
    } else {
      toasts.show(strings.t('road.convoyGone'), 'info');
    }
  });
  events.on('WeeklyCupEnded', ({ rank, credits, crate }) => {
    const place = strings.number(rank);
    if (credits > 0 && crate !== null) {
      audio.fanfare();
      toasts.show(strings.t('toast.cupWon', { place, credits: strings.money(credits), crate: strings.t(`crate.name.${crate}`) }), 'success');
    } else {
      toasts.show(strings.t('toast.cupEnded', { place }), 'info');
    }
  });
  events.on('RoadsideHelped', ({ reward }) => {
    audio.chime();
    toasts.show(strings.t('road.helped', { reward: strings.money(reward) }), 'success');
  });
  const roadsideFuelOffer = (): RoadsideFuelOffer => {
    if (fuel.missingLiters < 0.5) {
      return null;
    }
    if (fuel.isEmpty && economy.litersAffordable(economy.credits, true) === 0) {
      return 'emergency';
    }
    return { cost: strings.money(Math.min(fuel.fillUpCost(true), economy.credits)) };
  };
  const pause = (): void => {
    if (isDriving() && !paused && !result.isOpen && !hq.isOpen) {
      paused = true;
      pauseMenu.open(missions.active !== null, roadsideFuelOffer());
    }
  };
  const resume = (): void => {
    pauseMenu.close();
    paused = false;
  };
  const pauseMenu = new PauseMenu(ui, strings, {
    onPauseRequested: pause,
    onResume: () => {
      paused = false;
    },
    onRecover: () => {
      driving.recover();
      paused = false;
    },
    onRoadsideFuel: () => {
      refuel(true);
      paused = false;
    },
    onAbandon: () => {
      paused = false;
      missions.abandon(); // MissionFailed opens the result.
    },
    onMainMenu: () => {
      paused = false;
      gameState.transitionTo('mainMenu');
    },
    onControls: () => openControls(),
    onSettings: () => openSettings(),
    onMap: () => openMap(),
    onPhoto: () => openPhoto(),
  });
  // Photo mode, from the pause menu: the drive stays paused, the camera circles the truck, nothing else on the screen.
  const photoCamera = new PhotoCamera(driving.definition.body);
  /** Hands a picture on: Android's share sheet in the app (its module loaded at the first picture), else the browser's. */
  const sharePicture = async (picture: Blob, fileName: string): Promise<PhotoOutcome> => {
    if (!isNativeApp(window)) {
      return shareFileInBrowser(window, picture, fileName, strings.t('photo.shareText'));
    }
    const { shareFileInApp } = await import('./platform/native/fileShare');
    return shareFileInApp(picture, fileName, 'photos', strings.t('photo.shareText'), strings.t('photo.sheetTitle'));
  };
  const photoMode = new PhotoMode(ui, strings, {
    onOrbit: (dx, dy) => photoCamera.orbit(dx, dy),
    onZoom: (factor) => photoCamera.zoom(factor),
    onLook: (filter) => {
      renderHost.filter = filter;
    },
    onShoot: async (filter) => {
      try {
        const picture = await renderHost.capture((canvas) => photoPicture(document, canvas, filter));
        return await sharePicture(picture, photoFileName(new Date()));
      } catch (error) {
        logger.warn('The photo was not taken.', error);
        return 'failed';
      }
    },
    onClose: () => closePhoto(),
  });
  /** The photo was taken at a lookout: closing it goes back to the road, not to the pause menu. */
  let photoFromPlace = false;
  const openPhoto = (fromPlace = false): void => {
    if (!isDriving() || photoMode.isOpen) {
      return;
    }
    photoFromPlace = fromPlace;
    paused = true;
    pauseMenu.close();
    photoCamera.setBody(driving.definition.body);
    photoCamera.start(renderHost.camera, pose);
    showCamera(false); // The whole truck, the picture the right way round.
    root.dataset.photo = 'on';
    photoMode.open();
  };
  /** Back to the pause menu, the driving camera where it was. */
  const closePhoto = (): void => {
    if (!photoMode.isOpen) {
      return;
    }
    photoMode.close();
    delete root.dataset.photo;
    showCamera(onRoad());
    if (photoFromPlace) {
      photoFromPlace = false;
      paused = false;
    } else if (isDriving()) {
      pauseMenu.open(missions.active !== null, roadsideFuelOffer());
    }
  };
  // The cab radio: music made as it plays, a station at a tap (the button beside the camera's, or R).
  const radio = new CabRadio((run, ms) => {
    const timer = window.setInterval(run, ms);
    return () => window.clearInterval(timer);
  });
  radio.station = settings.radio;
  const tuneRadio = (): void => {
    if (!isDriving()) {
      return;
    }
    const next = nextRadioChoice(radio.station);
    radio.station = next;
    radioButton.show(next);
    settings = { ...settings, radio: next };
    saveSettings(storage, settings);
    toasts.show(next === 'off' ? strings.t('radio.off') : strings.t('radio.tuned', { station: strings.t(`radio.station.${next}`) }), 'info');
  };
  const radioButton = new RadioButton(ui, strings, tuneRadio);
  radioButton.show(settings.radio);
  const keyboard = new KeyboardInput(window, {
    onToggleCamera: toggleCamera,
    onRadio: tuneRadio,
    onHorn: honk,
    onSignal: signal,
    onHazards: hazards,
    onParkingBrake: parkingBrake,
    onEngineBrake: engineBrake,
    onAutoDrive: () => {
      if (onRoad() && !paused) {
        toggleAutoDrive();
      }
    },
    onStepOut: stepOutOrIn,
    onMap: () => {
      if (worldMap.isOpen) {
        closeMap();
      } else if (!settingsDialog.isOpen && !controlsDialog.isOpen && !newCompany.isOpen && !result.isOpen && !photoMode.isOpen && isDriving()) {
        openMap();
      }
    },
    onPause: () => {
      if (photoMode.isOpen) {
        closePhoto();
      } else if (goalsDialog.isOpen) {
        goalsDialog.close(); // Over the company panel, which stays.
      } else if (levelUpDialog.isOpen) {
        levelUpDialog.close(); // Over the result or the panel; its reward waits.
        // Collected, with another level's waiting: that one's turn. Not collected: it waits for the panel again.
        if (levelRewards.waitingLevel !== null && levelRewards.waitingLevel !== celebratedLevel) {
          celebrateLevel();
        }
      } else if (crateDialog.isOpen) {
        if (!crateDialog.isOpening) {
          crateDialog.close(); // The same.
          celebrateLevel(); // As its close button: another level's reward may still wait.
        }
      } else if (settingsDialog.isOpen) {
        settingsDialog.close(); // Over the pause menu, which stays.
      } else if (controlsDialog.isOpen) {
        controlsDialog.close(); // The same.
      } else if (worldMap.isOpen) {
        closeMap();
      } else if (hq.isOpen) {
        closePanel();
      } else if (pauseMenu.isOpen) {
        resume();
      } else {
        pause();
      }
    },
  });

  const menuMessage = (): string | null => (persistent ? null : strings.t('menu.storageOff'));
  /** What the garage shows on the truck before it is bought (the company panel's previews); null for nothing. */
  let truckPreview: TruckPreview | null = null;
  /** The place picked on the main menu to start at: the truck is shown there behind the menu. */
  let menuPreview: StartPlace | null = null;
  /**
   * Shows the truck being driven, with its paint and upgraded parts, or with
   * what the garage previews on it: another look gets its own view, and the
   * camera follows it.
   */
  /** The head office as the company has built it, in the colour of the truck it drives. */
  const showHeadOffice = (): void => {
    const active = session.isActive ? garage.activeTruck : null;
    const companyColor = active?.paint?.color ?? driving.definition.factoryColor;
    headOffice?.setLevels((facilityId) => (session.isActive ? facilities.levelOf(facilityId) : 0), companyColor);
    // A convoy contract's trucks are the company's: in its colour too.
    roadEventsView.setFollowerPaint(companyColor);
  };
  showHeadOffice();
  const showTruck = (): void => {
    // Before a company is loaded (the main menu at the start), the truck behind the menu wears its factory colour.
    const active = session.isActive ? garage.activeTruck : null;
    let definition = driving.definition;
    let paint = active?.paint?.color ?? definition.factoryColor;
    let fitted = active?.upgrades ?? {};
    let livery = active === null ? 'classic' : liveries.liveryOf(active.instanceId).pattern;
    if (truckPreview?.kind === 'livery') {
      livery = content.liveries.get(truckPreview.liveryId).pattern;
    } else if (truckPreview?.kind === 'paint') {
      paint = truckPreview.paintId === null ? definition.factoryColor : content.paints.get(truckPreview.paintId).color;
    } else if (truckPreview?.kind === 'upgrade') {
      const upgrade = content.upgrades.get(truckPreview.upgradeId);
      fitted = { ...fitted, [upgrade.id]: Math.min(upgrade.levels.length, (fitted[upgrade.id] ?? 0) + 1) };
    } else if (truckPreview?.kind === 'truck') {
      const model = content.vehicles.get(truckPreview.definitionId);
      const owned = garage.trucks.find((candidate) => candidate.definition.id === model.id);
      definition = model;
      paint = owned?.paint?.color ?? model.factoryColor;
      fitted = owned?.upgrades ?? {};
      livery = owned === undefined ? 'classic' : liveries.liveryOf(owned.instanceId).pattern;
    }
    const options: TruckViewOptions = {
      lampGlows,
      castShadows,
      sky: environment.sky,
      light: environment.light,
      paint,
      looks: truckLooks(fitted, content.upgrades.all),
      livery,
      ...(session.isActive && liveries.trailerText !== null ? { trailerText: liveries.trailerText } : {}),
    };
    if (truck.key !== truckViewKey(definition, options)) {
      truck.dispose();
      truck = new TruckView(renderHost.scene, definition, options);
      // The street lamps and the traffic's headlights light the new truck too (its own shine ahead of it), and the
      // clouds shade it.
      shadeScene();
      cameraRig.setBody(definition.body, definition.trailer ?? null);
      showCamera(onRoad());
    }
    truck.setLoaded(truckPreview?.kind !== 'truck' && driving.cargoMassKg > 0);
    root.dataset.vehicle = driving.definition.id;
    root.dataset.paint = active?.paint?.id ?? 'factory';
    root.dataset.truckView = truck.key;
  };
  const enterCompany = (): void => {
    truckPreview = null;
    menuPreview = null;
    showTruck();
    showHeadOffice();
    syncMissionView();
    root.dataset.tutorialStep = tutorial.step;
    gameState.transitionTo('driving');
  };
  /**
   * Where a new company's truck starts: the place picked on the main menu (a
   * new company's own start for `left`), in the region of the places shown
   * or the one picked.
   */
  let newCompanyStart = HOME_START_ID;
  let newCompanyRegion = config.newGame.startingMapId;
  const newCompany = new NewCompanyDialog(ui, strings, {
    onStart: (companyName) => {
      if (driving.world.id !== newCompanyRegion) {
        // Another region than the one built: the game starts again there to found it.
        if (validateCompanyName(companyName).ok && leavePendingBoot(tabStorage, { mapId: newCompanyRegion, newCompany: { name: companyName, startId: newCompanyStart } })) {
          window.location.reload();
          return null;
        }
      }
      const founded = session.startNewGame(companyName, newCompanyStart, driving.world.id);
      if (!founded.ok) {
        return founded.error;
      }
      newCompany.close();
      enterCompany();
      return null;
    },
    onBack: () => newCompany.close(),
  });
  /** The region of the places the main menu shows: the saved company's, or the starting region without one. */
  const menuRegion = (): string => {
    const read = session.readSave();
    return read.ok && content.maps.has(read.value.mapId) ? read.value.mapId : config.newGame.startingMapId;
  };
  const mainMenu = new MainMenu(ui, strings, {
    onContinue: (startId, regionId) => {
      const continued = session.continueGame(regionId === null ? startId : LEFT_START_ID);
      if (!continued.ok) {
        showMainMenu(strings.t(`menu.problem.${continued.error}`));
        return;
      }
      // What the warehouse's rent took while the game was closed: waiting at the head office.
      if (rent.waiting > 0) {
        toasts.show(strings.t('toast.rentWaiting', { money: strings.money(rent.waiting) }), 'info');
      }
      // The region over the water picked: straight on board its ferry, without the drive to the terminal.
      const gate = regionId === null ? undefined : driving.world.gates.find((candidate) => candidate.toMapId === regionId);
      if (gate === undefined || !crossBy(gate)) {
        enterCompany();
      }
    },
    onNewCompany: (startId, regionId) => {
      newCompanyRegion = regionId ?? menuRegion();
      newCompanyStart = regionId !== null || startId === LEFT_START_ID ? HOME_START_ID : startId;
      newCompany.open(
        session.hasSavedGame(),
        content.maps.has(newCompanyRegion) ? suggestedCompanyName(strings, content.maps.get(newCompanyRegion)) : '',
      );
    },
    onPreviewStart: (place) => {
      menuPreview = place;
    },
    onControls: () => openControls(),
    onLanguage: () => {
      openSettings();
      settingsDialog.openAtLanguage();
    },
    onSettings: () => openSettings(),
    onShop: () => openShop(),
    onWhatsNew: () => openWhatsNew(),
    onEarningsBoost: () => startEarningsBoost(),
    onMap: () => openMap(true),
  });
  /**
   * The main menu as the save stands: the saved company's card (its truck
   * shown behind the menu, where it was left), where a drive can start, and
   * `problem` (a load problem), the save's own or saving being off.
   */
  const showMainMenu = (problem: string | null = null): void => {
    const read = session.readSave();
    const saved = read.ok ? read.value : null;
    const readProblem = read.ok || read.error === 'missing' ? null : strings.t(`menu.problem.${read.error}`);
    // The saved company's truck behind the menu, until the company is loaded.
    const model = saved === null || session.isActive ? null : saved.truckModelId;
    const shownModel = truckPreview?.kind === 'truck' ? truckPreview.definitionId : null;
    if (model !== shownModel) {
      truckPreview = model === null || model === driving.definition.id ? null : { kind: 'truck', definitionId: model };
      showTruck();
    }
    mainMenu.update({
      saved,
      truckWhere: saved === null ? null : whereLeft(saved),
      places: session.startPlaces(saved),
      regions: (content.maps.get(menuRegion()).gates ?? []).map((gate) => ({
        mapId: gate.toMapId,
        lockedUntilLevel: saved !== null && saved.level < (gate.requiredCompanyLevel ?? 1) ? (gate.requiredCompanyLevel ?? 1) : null,
      })),
      startLocked: saved !== null && saved.contract !== null,
      message: problem ?? readProblem ?? menuMessage(),
    });
  };
  /** Where the saved company's truck was left, in words: at a depot or the rest area, or on the road near a town. */
  const whereLeft = (saved: SaveSummary): string => {
    const world = driving.world;
    const truck = saved.truck;
    if (saved.mapId !== world.id) {
      return strings.t('hq.location.road');
    }
    const x = truck?.x ?? world.spawn.x;
    const z = truck?.z ?? world.spawn.z;
    const heading = truck?.headingRadians ?? world.spawn.heading;
    const ahead = content.vehicles.get(saved.truckModelId).body.wheelbaseMeters / 2;
    const point = world.servicePointAt(x + Math.sin(heading) * ahead, z + Math.cos(heading) * ahead);
    if (point !== null) {
      return locationText(strings, point);
    }
    const city = nearestDepotCity(world.depots, x, z);
    return city === null ? strings.t('hq.location.road') : strings.t('menu.card.near', { city: strings.cityName(city) });
  };
  /** Keeps the clock's time in the settings as the day goes on, so the next visit picks it up. */
  const keepClock = (): void => {
    if (requestedTime === null && timeOfDay.flow !== 'device') {
      settings = { ...settings, clockMinutes: timeOfDay.minutes };
      saveSettings(storage, settings);
    }
  };
  /**
   * Marks the time of day's look on the page (`data-daylight`: day, dawn,
   * dusk or night, for the tests), and says so on the road when it turns to
   * dawn, dusk or night.
   */
  const showDaylight = (): void => {
    const shown = timeOfDay.shown;
    if (shown === shownDaylight) {
      return;
    }
    const first = shownDaylight === '';
    shownDaylight = shown;
    root.dataset.daylight = shown;
    if (!first && shown !== 'day' && isDriving()) {
      toasts.show(strings.t(`daylight.${shown}.message`), 'info');
    }
  };
  /** Says so when the morning mist comes down thick while driving (e2e tests read the page's data-mist). */
  const showMist = (mist: number): void => {
    const shown = mist >= THICK_MIST ? 'thick' : 'none';
    if (shown === shownMist) {
      return;
    }
    const first = shownMist === '';
    shownMist = shown;
    root.dataset.mist = shown;
    if (!first && shown === 'thick' && isDriving()) {
      toasts.show(strings.t('mist.message'), 'info');
    }
  };
  /** The time today of each of the Settings' clock presets (they move with the seasons). */
  const clockPresets = (): Record<ClockPreset, number> => {
    const presets = {} as Record<ClockPreset, number>;
    for (const preset of CLOCK_PRESETS) {
      presets[preset] = timeOfDay.timeOf(preset);
    }
    return presets;
  };
  const openSettings = (): void => {
    keepClock();
    settingsDialog.showClock(timeOfDay.minutes, clockPresets());
    settingsDialog.restoreAllowed = gameState.current === 'mainMenu';
    settingsDialog.open();
  };
  /**
   * Settings' backup: the company's save as a file, handed to Android's
   * share sheet in the app (to the player's files, a drive, a message), in a
   * browser to its share sheet on a phone where it takes the file, else
   * downloaded.
   */
  const backUpCompany = async (): Promise<void> => {
    const exported = session.exportBackup();
    if (!exported.ok) {
      toasts.show(strings.t(exported.error === 'missing' ? 'backup.none' : 'backup.failed'), 'warning');
      return;
    }
    const read = session.readBackup(exported.value);
    const file = new Blob([exported.value], { type: 'application/json' });
    const fileName = backupFileName(read.ok ? read.value.companyName : '', new Date());
    try {
      const outcome = isNativeApp(window)
        ? await (await import('./platform/native/fileShare')).shareFileInApp(
            file,
            fileName,
            'backups',
            strings.t('backup.shareText'),
            strings.t('backup.sheetTitle'),
          )
        : await shareFileInBrowser(window, file, fileName, strings.t('backup.shareText'));
      if (outcome !== 'cancelled') {
        toasts.show(strings.t(outcome === 'saved' ? 'backup.saved' : 'backup.shared'), 'success');
      }
    } catch (error) {
      logger.warn('The backup could not be handed on.', error);
      toasts.show(strings.t('backup.failed'), 'warning');
    }
  };
  /** The backup file the player picked, read and asked about, until they answer. */
  let pendingBackup: string | null = null;
  /** The backup's company replaces the player's; the game starts again to load it. */
  const restoreBackup = (): void => {
    const text = pendingBackup;
    pendingBackup = null;
    if (text === null || gameState.current !== 'mainMenu') {
      return;
    }
    const read = session.readBackup(text);
    const restored = session.restoreBackup(text);
    if (!restored.ok) {
      const problem =
        restored.error === 'unreadable' || restored.error === 'unsealed' || restored.error === 'tooNew' ? restored.error : 'failed';
      toasts.show(strings.t(`restore.${problem}`), 'warning');
      return;
    }
    toasts.show(strings.t('restore.done', { company: read.ok ? read.value.companyName : '' }), 'success');
    if (persistent) {
      window.setTimeout(() => window.location.reload(), RESTART_AFTER_RESTORE_MS);
    } else {
      // Kept only in memory: starting again would lose it. The main menu continues it.
      settingsDialog.close();
      showMainMenu();
    }
  };
  const settingsDialog = new SettingsDialog(
    ui,
    strings,
    {
      ...settings,
      // What the device's own language setting gives (the list names it).
      deviceLanguage: chooseLanguage(null, navigator.languages ?? [navigator.language]),
      quality: qualityChoice,
      qualityInUse: quality,
      frameRate: settings.frameRate,
      clockMinutes: timeOfDay.minutes,
      timeFlow: timeOfDay.flow,
      clockPresets: clockPresets(),
      weather: weatherChoiceFor(weather.held),
      season: season.held ?? 'auto',
      vibration: canVibrate ? settings.vibration : null,
      cloudSave: mirrored === null ? null : platform === 'ios' ? 'ios' : 'android',
      about: {
        version: __APP_VERSION__,
        // In the app, the build says which ads it carries (docs/RELEASE.md): "149" has the game's own, "149-testads"
        // Google's test ads (they never pay), "149-noads" none. A phone shows at a glance what went to Google Play. The
        // iPhone app always carries ads: its own once their ids are filled in (iosAdmob.ts), Google's test ads before.
        build: !isNativeApp(window)
          ? __APP_BUILD__
          : platform === 'ios'
            ? IOS_ADMOB_TESTING
              ? `${__APP_BUILD__}-testads`
              : __APP_BUILD__
            : __ADS__.mode !== 'live'
              ? `${__APP_BUILD__}-${__ADS__.mode === 'test' ? 'testads' : 'noads'}`
              : __APP_BUILD__,
        privacyUrl: PRIVACY_POLICY_URL,
        // The apps hand a link they are sent to to the phone's browser; a browser opens it in a new tab.
        linksInPlace: isNativeApp(window),
      },
    },
    {
    onLanguage: (choice) => {
      // The game restarts in it. A `?lang=` would win over the setting, so it goes, unless storage forgets the
      // setting: then the address carries the choice (as with a new graphics setting).
      settings = { ...settings, language: choice };
      if ((saveSettings(storage, settings) && persistent) || choice === 'auto') {
        query.delete('lang');
      } else {
        query.set('lang', choice);
      }
      const search = query.toString();
      if (search === window.location.search.replace(/^\?/, '')) {
        window.location.reload();
      } else {
        window.location.search = search;
      }
    },
    onQuality: (choice) => {
      // A preset changes what the game builds at boot: start again with it. A `?quality=` would win over the
      // setting, so it goes, unless storage forgets the setting: then the address carries the choice. Kept in the
      // settings in memory too: leaving the page saves them again (the clock), and must not bring back the old one.
      settings = { ...settings, quality: choice };
      if (saveSettings(storage, settings) && persistent) {
        query.delete('quality');
      } else {
        query.set('quality', choice);
      }
      window.location.search = query.toString();
    },
    onFrameRate: (choice) => {
      settings = { ...settings, frameRate: choice };
      saveSettings(storage, settings);
      applyFrameRate(choice);
    },
    onSound: (on) => {
      settings = { ...settings, sound: on };
      saveSettings(storage, settings);
      audio.enabled = on;
    },
    onVibration: (on) => {
      settings = { ...settings, vibration: on };
      saveSettings(storage, settings);
      haptics.enabled = on;
    },
    onReminders: (on) => {
      void reminders.setOn(on).then((coming) => {
        if (on) {
          toastReminders(coming);
        }
      });
    },
    onStats: (on) => {
      settings = { ...settings, stats: on };
      saveSettings(storage, settings);
      perfOverlay.visible = on || config.debug.showPerfOverlay;
    },
    onClock: (minutes) => {
      timeOfDay.set(minutes);
      settings = { ...settings, clockMinutes: timeOfDay.minutes };
      saveSettings(storage, settings);
    },
    onTimeFlow: (flow) => {
      timeOfDay.flow = flow;
      settings = { ...settings, timeFlow: flow, clockMinutes: timeOfDay.minutes };
      saveSettings(storage, settings);
      settingsDialog.showClock(timeOfDay.minutes, clockPresets());
    },
    onWeather: (choice) => {
      weather.hold(choice === 'auto' ? null : choice);
      settings = { ...settings, weather: choice };
      saveSettings(storage, settings);
    },
    onSeason: (choice) => {
      season.hold(choice === 'auto' ? null : choice);
      settings = { ...settings, season: choice };
      saveSettings(storage, settings);
    },
    loadLicenses: () =>
      fetch('licenses.txt').then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status))))),
    onRestorePurchases: () => restorePurchases(),
    onAdPrivacy: () => {
      void monetization.showPrivacyOptions().then(showPurchaseOptions);
    },
    onBackup: () => void backUpCompany(),
    onBackupFile: (text) => {
      const read = session.readBackup(text);
      if (!read.ok) {
        pendingBackup = null;
        toasts.show(strings.t(`restore.${read.error}`), 'warning');
        return;
      }
      pendingBackup = text;
      settingsDialog.confirmRestore(
        strings.t('settings.restoreConfirm', {
          company: read.value.companyName,
          level: strings.number(read.value.level),
          credits: strings.money(read.value.credits),
        }),
      );
    },
    onRestoreBackup: () => restoreBackup(),
    onClose: () => settingsDialog.close(),
    },
  );
  // The shop: Google Play in the Android app, the App Store in the iPhone app (`?store=simulated` in a browser). It
  // opens from the main menu and from a premium colour in the garage; Settings restore the purchases.
  const shop = new ShopDialog(ui, strings, {
    onBuy: (id) => {
      shop.busy = true;
      void monetization.buy(id).then((outcome) => {
        shop.busy = false;
        if (outcome === 'purchased') {
          toasts.show(strings.t('shop.purchased', { product: strings.t(`product.${id}.name`) }), 'success');
        } else if (outcome === 'pending') {
          toasts.show(strings.t('shop.pending'), 'info');
        } else if (outcome === 'failed') {
          toasts.show(strings.t('shop.failed'), 'warning');
        }
        fillShop();
      });
    },
    onRestore: () => restorePurchases(),
    onClose: () => shop.close(),
  });
  /** What is on sale, with the store's prices, into the open shop. */
  const fillShop = (): void => {
    void monetization.productsForSale().then((products) => {
      if (shop.isOpen) {
        shop.show(products, (id) => monetization.offersNothingNew(id));
      }
    });
  };
  const openShop = (): void => {
    shop.open();
    fillShop();
  };
  // What's New: the update's release notes (the store's own words), once after each update and from the main menu.
  const whatsNew = new WhatsNewDialog(ui, strings, { onClose: () => whatsNew.close() });
  const openWhatsNew = (): void => {
    const notes = notesIn(__RELEASE_NOTES__, strings.language);
    if (notes !== null) {
      // The patch notes: the releases before this one, newest first (this build's own notes are the first section).
      const earlier = __RELEASE_HISTORY__.filter((release) => release.build !== __APP_BUILD__).flatMap((release) => {
        const text = notesIn(release.notes, strings.language);
        return text === null || text === notes ? [] : [{ build: release.build, notes: text }];
      });
      whatsNew.open(notes, __APP_BUILD__ === DEVELOPMENT_BUILD ? __APP_VERSION__ : `${__APP_VERSION__} (${__APP_BUILD__})`, earlier);
    }
  };
  const restorePurchases = (): void => {
    shop.busy = true;
    void monetization.restorePurchases().then((restored) => {
      shop.busy = false;
      toasts.show(strings.t(restored ? 'shop.restored' : storeText('shop.restoreFailed')), restored ? 'success' : 'warning');
    });
  };
  /** The shop's button and Settings' purchase options, as the store and the ads come up. */
  const showPurchaseOptions = (): void => {
    settingsDialog.showPurchaseOptions(monetization.storeEnabled, monetization.privacyOptionsRequired);
    mainMenu.shopVisible = monetization.storeEnabled;
    showEarningsBoost();
  };
  /** The main menu's earnings boost: on offer, or its time left (checked every so often: a minute ticks by). */
  const showEarningsBoost = (): void => {
    const boost = monetization.earningsBoost;
    mainMenu.earningsBoost = {
      percent: strings.percent(boost.share),
      minutes: boost.minutes,
      minutesLeft: boost.minutesLeft,
      offered: boost.offered,
      withAd: !monetization.adsRemoved,
    };
  };
  const startEarningsBoost = (): void => {
    void monetization.startEarningsBoost().then((started) => {
      if (started.ok) {
        const boost = monetization.earningsBoost;
        toasts.show(strings.t('toast.boostStarted', { percent: strings.percent(boost.share), minutes: boost.minutes }), 'success');
      } else if (started.error !== 'used') {
        boostFailed(started.error);
      }
      showEarningsBoost();
    });
  };
  window.setInterval(showEarningsBoost, EARNINGS_BOOST_REFRESH_MS);
  /** The controls as set now, for their page. */
  const controlsShown = () => ({
    steering: settings.steering,
    tiltSensitivity: settings.tiltSensitivity,
    controlSize: settings.controlSize,
    camera: settings.camera,
  });
  // The controls' page, before a drive (the main menu) or during one (the pause menu). The keys only where there
  // is a keyboard: a mouse or touchpad points finely.
  const controlsDialog = new ControlsDialog(ui, strings, controlsShown(), window.matchMedia('(any-pointer: fine)').matches, {
    onSteering: (mode) => {
      settings = { ...settings, steering: mode };
      saveSettings(storage, settings);
      applySteering(mode);
    },
    onTiltSensitivity: (sensitivity) => {
      settings = { ...settings, tiltSensitivity: sensitivity };
      saveSettings(storage, settings);
      tilt.sensitivity = sensitivity;
    },
    onControlSize: (size) => {
      settings = { ...settings, controlSize: size };
      saveSettings(storage, settings);
      touch.size = size;
    },
    onCamera: (mode) => {
      settings = { ...settings, camera: mode };
      saveSettings(storage, settings);
      cameraRig.currentMode = mode;
      lookAround.reset();
      showCamera(onRoad());
    },
    onClose: () => controlsDialog.close(),
  });
  const openControls = (): void => {
    controlsDialog.show(controlsShown());
    controlsDialog.open();
  };
  const hq = new CompanyHq(
    ui,
    strings,
    {
      content,
      driving,
      missions,
      rent,
      economy,
      company,
      fuel,
      damage,
      garage,
      usedTrucks,
      weeklyCup,
      cupRewards: config.weeklyCup.rewards,
      upgrades,
      specialEvents,
      dailyContracts,
      fleet,
      rivals,
      facilities,
      research,
      news,
      researchPoints: {
        perDelivery: config.research.pointsPerDelivery,
        perPerfectDelivery: config.research.pointsPerDelivery + config.research.perfectBonusPoints,
      },
      clock,
      monetization,
      supplies,
      liveries,
      liveryPicture,
      roadDirt,
    },
    {
      onAbandon: () => {
        closePanel();
        missions.abandon(); // MissionFailed opens the result.
      },
      onAccept: (missionId) => {
        const accepted = missions.accept(missionId);
        if (accepted.ok) {
          closePanel();
        } else {
          logger.warn(`Could not take ${missionId}: ${accepted.error}.`);
        }
      },
      onRefuel: () => refuel(false),
      onRepair: repair,
      onRefuelDiscounted: refuelDiscounted,
      onRepairDiscounted: repairDiscounted,
      onRefuelToken: refuelToken,
      onRepairToken: repairToken,
      onBuyLivery: (liveryId) => {
        const bought = liveries.buy(liveryId);
        if (bought.ok) {
          audio.chime();
          // Bought for the company: on the truck being driven at once.
          liveries.apply(garage.activeTruck.instanceId, liveryId);
          toasts.show(strings.t('toast.liveryBought', { livery: strings.t(`livery.${liveryId}.name`) }), 'success');
        } else if (bought.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        }
      },
      onApplyLivery: (liveryId) => {
        if (liveries.apply(garage.activeTruck.instanceId, liveryId).ok) {
          toasts.show(strings.t('toast.liveryApplied', { livery: strings.t(`livery.${liveryId}.name`) }), 'success');
        }
      },
      onSetTrailerText: (text) => {
        const set = liveries.setTrailerText(text, strings.language);
        if (set.ok) {
          toasts.show(strings.t('toast.trailerText', { text: set.value ?? DEFAULT_TRAILER_TEXT }), 'success');
        }
      },
      onOpenShop: () => openShop(),
      onBuyTruck: (definitionId) => {
        const bought = garage.buy(definitionId);
        if (bought.ok) {
          toasts.show(strings.t('toast.truckBought', { truck: strings.vehicleName(definitionId) }), 'success');
        } else if (bought.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else if (bought.error === 'garageFull') {
          toasts.show(strings.t('toast.garageFull'), 'warning');
        } else {
          logger.warn(`Could not buy ${definitionId}: ${bought.error}.`);
        }
      },
      onBuyUsedTruck: (index) => {
        const bought = usedTrucks.buy(index);
        if (bought.ok) {
          toasts.show(strings.t('toast.usedTruckBought', { truck: strings.vehicleName(bought.value.definition.id) }), 'success');
        } else if (bought.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else if (bought.error === 'garageFull') {
          toasts.show(strings.t('toast.garageFull'), 'warning');
        } else {
          logger.warn(`Could not buy used truck ${index}: ${bought.error}.`);
        }
      },
      onSellTruck: (instanceId) => {
        const definitionId = garage.trucks.find((truck) => truck.instanceId === instanceId)?.definition.id;
        const sold = garage.sell(instanceId);
        if (sold.ok && definitionId !== undefined) {
          audio.chime();
          toasts.show(strings.t('toast.truckSold', { truck: strings.vehicleName(definitionId), price: strings.money(sold.value) }), 'success');
        } else if (!sold.ok) {
          logger.warn(`Could not sell ${instanceId}: ${sold.error}.`);
        }
      },
      onPaintTruck: (instanceId, paintId) => {
        const painted = garage.paint(instanceId, paintId);
        if (painted.ok) {
          const paint = paintId === null ? strings.t('hq.garage.factoryPaint') : strings.t(`paint.${paintId}.name`);
          toasts.show(strings.t('toast.painted', { truck: strings.vehicleName(painted.value.definition.id), paint }), 'success');
        } else if (painted.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else {
          logger.warn(`Could not paint ${instanceId} ${paintId}: ${painted.error}.`);
        }
      },
      onSwitchTruck: (instanceId) => {
        const switched = garage.switchTo(instanceId);
        if (switched.ok) {
          toasts.show(strings.t('toast.truckSwitched', { truck: strings.vehicleName(switched.value.definition.id) }), 'success');
        } else if (switched.error === 'onTheRoad') {
          toasts.show(strings.t('toast.truckOnTheRoad'), 'warning');
        } else {
          logger.warn(`Could not switch to ${instanceId}: ${switched.error}.`);
        }
      },
      onHireDriver: (driverId) => {
        const hired = fleet.hire(driverId);
        if (hired.ok) {
          toasts.show(strings.t('toast.driverHired', { driver: driverName(strings, hired.value.definition) }), 'success');
        } else if (hired.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else {
          logger.warn(`Could not hire ${driverId}: ${hired.error}.`);
        }
      },
      onDismissDriver: (driverId) => {
        const dismissed = fleet.dismiss(driverId);
        if (dismissed.ok) {
          toasts.show(strings.t('toast.driverDismissed', { driver: driverName(strings, { id: driverId }) }), 'info');
        } else {
          logger.warn(`Could not dismiss ${driverId}: ${dismissed.error}.`);
        }
      },
      onAssignDriver: (driverId, instanceId) => {
        const assigned = fleet.assign(driverId, instanceId);
        if (assigned.ok) {
          const truckName = `${strings.vehicleName(garage.trucks.find((owned) => owned.instanceId === instanceId)!.definition.id)} ${truckNumber(instanceId)}`;
          toasts.show(strings.t('toast.fleetSentOut', { driver: driverName(strings, { id: driverId }), truck: truckName }), 'success');
        } else {
          logger.warn(`Could not send ${instanceId} out with ${driverId}: ${assigned.error}.`);
        }
      },
      onBuyTruckFor: (driverId) => {
        const sent = fleet.buyTruckFor(driverId);
        if (sent.ok) {
          const instanceId = sent.value.truckInstanceId!;
          const truckName = `${strings.vehicleName(garage.trucks.find((owned) => owned.instanceId === instanceId)!.definition.id)} ${truckNumber(instanceId)}`;
          toasts.show(strings.t('toast.fleetSentOut', { driver: driverName(strings, { id: driverId }), truck: truckName }), 'success');
        } else if (sent.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else if (sent.error === 'garageFull') {
          toasts.show(strings.t('toast.garageFull'), 'warning');
        } else {
          logger.warn(`Could not buy ${driverId} a truck: ${sent.error}.`);
        }
      },
      onRecallTruck: (driverId) => {
        const instanceId = fleet.hired.find((driver) => driver.definition.id === driverId)?.truckInstanceId ?? null;
        const recalled = fleet.recall(driverId);
        if (recalled.ok && instanceId !== null) {
          const truckName = `${strings.vehicleName(garage.trucks.find((owned) => owned.instanceId === instanceId)!.definition.id)} ${truckNumber(instanceId)}`;
          toasts.show(strings.t('toast.fleetCalledBack', { truck: truckName }), 'info');
        } else if (!recalled.ok) {
          logger.warn(`Could not call ${driverId}'s truck back: ${recalled.error}.`);
        }
      },
      onCampaign: (cityId) => {
        const run = rivals.runCampaign(cityId);
        if (run.ok) {
          toasts.show(strings.t('toast.campaignRun', { city: strings.cityName(cityId) }), 'success');
        } else if (run.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else if (run.error === 'coolingDown') {
          toasts.show(strings.t('toast.campaignCoolingDown'), 'warning');
        } else {
          logger.warn(`Could not run a campaign in ${cityId}: ${run.error}.`);
        }
      },
      onBuyOut: (rivalId) => {
        const bought = rivals.acquire(rivalId);
        if (bought.ok) {
          toasts.show(strings.t('toast.rivalAcquired', { company: strings.rivalName(rivalId) }), 'success');
        } else if (bought.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else if (bought.error === 'tooStrong') {
          toasts.show(strings.t('toast.rivalTooStrong'), 'warning');
        } else {
          logger.warn(`Could not buy ${rivalId} out: ${bought.error}.`);
        }
      },
      onCollectRent: () => {
        const collected = rent.collect();
        if (collected.ok) {
          audio.chime();
          toasts.show(strings.t('toast.rentCollected', { money: strings.money(collected.value) }), 'success');
        }
      },
      onBuildFacility: (facilityId) => {
        const built = facilities.build(facilityId);
        if (built.ok) {
          toasts.show(strings.t('toast.facilityBuilt', { facility: strings.facilityName(facilityId), level: built.value }), 'success');
        } else if (built.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else {
          logger.warn(`Could not build ${facilityId}: ${built.error}.`);
        }
      },
      onResearch: (researchId) => {
        const researched = research.research(researchId);
        if (researched.ok) {
          audio.fanfare();
          toasts.show(strings.t('toast.researched', { research: strings.researchName(researchId) }), 'success');
        } else if (researched.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else {
          logger.warn(`Could not research ${researchId}: ${researched.error}.`);
        }
      },
      onBuyUpgrade: (upgradeId) => {
        const fitted = upgrades.buy(upgradeId);
        if (fitted.ok) {
          toasts.show(strings.t('toast.upgraded', { upgrade: strings.upgradeName(upgradeId), level: fitted.value }), 'success');
        } else if (fitted.error === 'insufficientFunds') {
          toasts.show(strings.t('toast.notEnoughCredits'), 'warning');
        } else {
          logger.warn(`Could not fit ${upgradeId}: ${fitted.error}.`);
        }
      },
      onPreview: (preview) => {
        truckPreview = preview;
        showTruck();
        // The showroom turns to what is previewed.
        if (preview?.kind === 'upgrade') {
          cameraRig.turnShowcaseTo(SHOWCASE_PART_ANGLES[content.upgrades.get(preview.upgradeId).look]);
        } else if (preview?.kind === 'paint') {
          cameraRig.turnShowcaseTo(SHOWCASE_PAINT_ANGLE);
        }
      },
      onOpenMap: () => openMap(),
      onOpenGoals: () => goalsDialog.open(goalsShown(), careerShown(), passShown()),
      onOpenCrates: () => openCrates(),
      onClose: () => closePanel(),
    },
  );
  // The company's pages from the road.
  const dock = new HudDock(ui, strings, (tab) => openPanel(tab));
  /**
   * Opens the company panel on `tab` over the road. The truck waits; if it
   * was moving, traffic and weather wait with it, else the world goes on.
   */
  const openPanel = (tab: HqTab): void => {
    if (!isDriving() || paused || result.isOpen || otherVehicle()) {
      return;
    }
    if (hq.isOpen) {
      hq.selectTab(tab);
      return;
    }
    worldHeld = Math.abs(driving.vehicle.speed) > PANEL_STANDSTILL_SPEED;
    lookAround.reset();
    hq.open(tab);
    showGoalsWaiting();
    showCratesWaiting();
    showHud();
    celebrateLevelSoon(400);
  };
  /** Back on the road: straight ahead the way the phone is held now. */
  const closePanel = (): void => {
    if (!hq.isOpen) {
      return;
    }
    hq.close();
    showHud();
    tilt.level();
    offerDailyReward();
  };
  /** The drive stands still while the map is open over the road; it goes on when the map closes, unless paused before. */
  let pausedForMap = false;
  /** Opens the full map; from the main menu (`aroundTruck`), on the truck where the drive would start. */
  const openMap = (aroundTruck = false): void => {
    if (worldMap.isOpen) {
      return;
    }
    if (isDriving() && !paused) {
      paused = true;
      pausedForMap = true;
    }
    worldMap.open(aroundTruck);
  };
  const closeMap = (): void => {
    worldMap.close();
    if (pausedForMap) {
      pausedForMap = false;
      paused = false;
    }
  };
  const worldMap = new WorldMap(ui, strings, mapPainter, mapSketch, driving, { rivals, company }, { onClose: closeMap });
  // The performance display, with `?debug` or switched on in Settings; its last line names the preset and GPU for test reports.
  const perfOverlay = new PerfOverlay(ui, `${quality} · ${renderHost.pipeline} · ${renderHost.gpu}`);
  perfOverlay.visible = config.debug.showPerfOverlay || settings.stats;

  /** The picked way of steering: its controls show, and tilt steering listens to the motion sensor only while picked. */
  const applySteering = (mode: SteeringMode): void => {
    touch.steering = mode;
    if (mode === 'tilt') {
      tilt.enable(); // From the Settings tap, iOS can ask for the motion sensor at once.
    } else {
      tilt.disable();
    }
  };
  /** Tilt steering's state on the tilt button (and for the e2e tests). Without a motion sensor, back to the wheel. */
  function showTilt(status: TiltStatus): void {
    touch.showTilt(status);
    root.dataset.tilt = status;
    if (status === 'unavailable') {
      settings = { ...settings, steering: 'wheel' };
      saveSettings(storage, settings);
      controlsDialog.show(controlsShown());
      applySteering('wheel');
      toasts.show(strings.t('toast.tiltUnavailable'), 'warning');
    }
  }
  root.dataset.tilt = tilt.status;
  applySteering(settings.steering);
  const tutorialHint = new TutorialHint(ui, hq.hintSlot, strings, () => tutorial.skip());
  /**
   * Where the tutorial's hint would show now: in the panel, over the road, or
   * nowhere (menus, pause, a result, the cab's tablet, or the rest area's counter in its place).
   */
  const hintPlace = (): TutorialPlace | null => {
    if (!isDriving() || paused || result.isOpen || tablet.isOpen || otherVehicle()) {
      return null;
    }
    if (hq.isOpen) {
      return 'panel';
    }
    return restArea.isOpen || placePanel.isOpen ? null : 'road';
  };

  /** Points the depot beacon and the test hook at the contract under way, and shows a flatbed's load. */
  const syncMissionView = (): void => {
    const target = missions.target;
    depots.setTarget(target?.depot.id ?? null, target?.kind);
    root.dataset.missionState = missions.active?.state ?? 'none';
    truck.setLoaded(driving.cargoMassKg > 0);
  };
  const refreshHq = (): void => {
    if (hq.isOpen) {
      hq.refresh();
      showGoalsWaiting();
      showCratesWaiting();
    }
    if (restArea.isOpen) {
      restArea.refresh();
    }
  };
  /** A blow: the view jolts and the phone buzzes, as hard as `strength` (CameraRig.shake's). */
  const jolt = (strength: number): void => {
    cameraRig.shake(strength);
    haptics.pulse(strength);
  };
  events.on('VehicleCollided', ({ impactSpeedMetersPerSecond }) => {
    audio.crash(impactSpeedMetersPerSecond);
    // A hard blow, or the truck slamming down on its side, jolts the view.
    jolt(Math.min(1.2, impactSpeedMetersPerSecond / BLOW_SHAKE_SPEED));
  });
  // Going over: the moment runs slow, and the panel offers to put it back on its wheels once it has come to rest.
  let overturns = 0;
  events.on('TruckOverturned', ({ speedMetersPerSecond }) => {
    if (speedMetersPerSecond >= ROLLOVER_SLOW_MOTION_SPEED) {
      slowMotion.trigger();
    }
    root.dataset.overturns = String(++overturns);
  });
  // Crashes: bits, sparks and dust fly, it sounds, and the view jolts as hard as the truck struck.
  let knockedOver = 0;
  let wrecked = 0;
  events.on('PropKnockedOver', ({ kind, x, z, speedMetersPerSecond, byTruck }) => {
    crashEffects.knock(kind, x, z, speedMetersPerSecond, driving.vehicle.heading);
    audio.knock(kind, speedMetersPerSecond);
    if (byTruck) {
      jolt(KNOCK_SHAKE[kind] * Math.min(1.5, speedMetersPerSecond / FULL_SHAKE_SPEED));
    }
    root.dataset.knockedOver = String(++knockedOver);
  });
  events.on('VehicleWrecked', ({ x, z, speedMetersPerSecond, color }) => {
    crashEffects.wreck(x, z, speedMetersPerSecond, driving.vehicle.heading, color);
    audio.wreck(speedMetersPerSecond);
    if (speedMetersPerSecond >= SLOW_MOTION_SPEED) {
      slowMotion.trigger();
    }
    jolt(WRECK_SHAKE * Math.min(1.5, speedMetersPerSecond / FULL_SHAKE_SPEED));
    root.dataset.wrecked = String(++wrecked);
  });
  events.on('MissionStateChanged', ({ current }) => {
    if (current === 'loaded') {
      audio.clunk();
    }
    syncMissionView();
    root.dataset.missionState = current;
  });
  events.on('CargoDamaged', () => hud.flashCargoDamage());
  events.on('MissionCompleted', (delivery) => {
    audio.chime();
    paused = true;
    pauseMenu.close();
    pauseMenu.buttonVisible = false;
    result.showCompleted(delivery.mission, delivery, economy.credits);
    // The stars, the pay counted up and the perfect streak (CrateService has seen the delivery already).
    const celebration = crates.lastDelivery;
    if (celebration !== null) {
      result.celebrate(celebration, delivery.reward.total, (tier) => openCrates(tier));
    }
    // The earnings boost's share, already paid, as a line of its own.
    if (monetization.earningsBoostPaid > 0) {
      result.showEarningsBoost(strings.percent(monetization.earningsBoost.share), monetization.earningsBoostPaid);
    }
    // The crates' boosters running, theirs (SupplyService has seen the delivery already).
    const boosted = supplies.lastDelivery;
    result.showBoosted(strings.percent(config.crates.boosters.payShare), boosted.pay, boosted.xp);
    // The research's pay bonus, already paid, and the research points earned (ResearchService has seen it too).
    const researched = research.lastDelivery;
    result.showResearch(strings.percent(research.perks.deliveryPayBonus), researched.pay, researched.points);
    // The safe-driving bonus, already paid: no fine and no knock on the way.
    result.showSafeDriving(strings.percent(config.roadEvents.safeDrivingShare), roadEvents.lastDelivery.pay);
    // A share of the pay again for a rewarded ad, if the player wants it (none in a build without ads).
    const bonus = monetization.deliveryBonusOffer;
    if (bonus > 0) {
      result.offerBonus(bonus, !monetization.adsRemoved, async () => {
        const claimed = await monetization.claimDeliveryBonus();
        if (claimed.ok) {
          return economy.credits;
        }
        boostFailed(claimed.error);
        return null;
      });
    }
  });
  events.on('PurchasesChanged', () => {
    showPurchaseOptions();
    refreshHq();
    if (shop.isOpen) {
      fillShop();
    }
  });
  events.on('MissionFailed', ({ mission, reason, reputationLost }) => {
    audio.fail();
    paused = true;
    pauseMenu.close();
    pauseMenu.buttonVisible = false;
    result.showFailed(mission, reason, reputationLost);
  });
  events.on('EventProgressed', ({ eventId, bonus, progress, reward }) => {
    const name = strings.eventName(eventId);
    const objective = objectiveText(strings, content.events.get(eventId).objective, progress);
    if (result.isOpen) {
      result.showEventProgress(name, bonus, objective, reward);
    } else {
      toasts.show(reward === null ? `${name}: ${objective}` : strings.t('toast.eventCompleted', { event: name }), 'success');
    }
  });
  events.on('CompanyLevelUp', ({ level }) => {
    if (result.isOpen) {
      result.showLevelUp(level);
      celebrateLevelSoon(1800); // Once the stars have landed.
    } else if (hq.isOpen) {
      celebrateLevelSoon(0);
    } else {
      toasts.show(strings.t('toast.levelReward', { level }), 'success');
    }
  });
  let warnedLowFuel = false;
  events.on('FuelChanged', ({ liters }) => {
    refreshHq();
    if (!isDriving()) {
      return;
    }
    if (liters <= 0) {
      toasts.show(strings.t('toast.outOfFuel'), 'warning');
    } else if (fuel.isLow && !warnedLowFuel) {
      toasts.show(strings.t('toast.lowFuel'), 'warning');
    }
    warnedLowFuel = fuel.isLow;
  });
  events.on('VehicleDamaged', ({ damage: total, addedDamage }) => {
    if (addedDamage >= 0.02) {
      const engine = strings.percent(1 - damagePerformance(total).torqueFactor);
      toasts.show(strings.t('toast.truckDamaged', { percent: strings.percent(total), engine }), 'warning');
    }
  });
  events.on('TutorialStepChanged', ({ step, previous }) => {
    root.dataset.tutorialStep = step;
    if (step === 'done' && previous === 'buyUpgrade') {
      toasts.show(strings.t('tutorial.finished'), 'success');
    }
  });
  events.on('WeatherChanged', ({ weatherId }) => {
    root.dataset.weather = weatherId;
    if (isDriving()) {
      toasts.show(strings.t(`weather.${weatherId}.message`), 'info');
    }
  });
  events.on('SeasonChanged', ({ season: now }) => {
    root.dataset.season = now;
    if (isDriving()) {
      toasts.show(strings.t(`season.${now}.message`), 'info');
    }
  });
  events.on('MoneyChanged', refreshHq);
  events.on('VehicleRepaired', refreshHq);
  events.on('VehiclePurchased', refreshHq);
  events.on('VehicleSold', refreshHq);
  // Paid for first, built after: the panel shows the new level (and the garage, the job board, what it brings).
  events.on('FacilityBuilt', refreshHq);
  events.on('FacilityBuilt', showHeadOffice);
  events.on('RentCollected', refreshHq);
  events.on('ResearchCompleted', refreshHq);
  // A dot on the company page's tab while a research step is within reach (points and credits).
  const showResearchReady = (): void => {
    hq.researchReady = research.readyCount(economy.credits) > 0;
  };
  for (const name of ['ResearchPointsChanged', 'ResearchCompleted', 'MoneyChanged', 'CompanyLevelUp', 'GameStateChanged'] as const) {
    events.on(name, showResearchReady);
  }
  for (const name of ['DriverHired', 'DriverDismissed', 'FleetTruckAssigned', 'FleetTruckRepaired'] as const) {
    events.on(name, refreshHq);
  }
  events.on('FleetJobCompleted', ({ driverId, originCityId, destinationCityId, profit, away }) => {
    refreshHq();
    if (!away) {
      const route = `${strings.cityName(originCityId)} → ${strings.cityName(destinationCityId)}`;
      toasts.show(strings.t('toast.fleetDelivered', { driver: driverName(strings, { id: driverId }), route, profit: strings.signedMoney(profit) }), 'success');
    }
  });
  events.on('FleetTruckRepaired', ({ driverId, cost }) =>
    toasts.show(strings.t('toast.fleetRepaired', { driver: driverName(strings, { id: driverId }), cost: strings.money(cost) }), 'info'),
  );
  events.on('FleetCaughtUp', ({ jobs, credits }) => {
    if (jobs > 0) {
      toasts.show(strings.t('toast.fleetAway', { jobs: strings.number(jobs), credits: strings.signedMoney(credits) }), 'success');
    }
  });
  // The rivals: the panel keeps up; the player hears of what touches their company.
  for (const name of ['RivalTruckBought', 'RivalAcquired'] as const) {
    events.on(name, refreshHq);
  }
  events.on('CityLeaderChanged', ({ cityId, previousId, leaderId, away }) => {
    refreshHq();
    if (away) {
      return;
    }
    const city = strings.cityName(cityId);
    if (leaderId === PLAYER_COMPANY_ID) {
      toasts.show(strings.t('toast.cityWon', { city, bonus: strings.percent(rivals.terms.leaderBonus) }), 'success');
    } else if (previousId === PLAYER_COMPANY_ID) {
      toasts.show(
        leaderId === null ? strings.t('toast.cityContested', { city }) : strings.t('toast.cityLost', { city, company: strings.rivalName(leaderId) }),
        'warning',
      );
    }
  });
  events.on('CampaignRun', ({ companyId, cityId, away }) => {
    refreshHq();
    if (!away && companyId !== PLAYER_COMPANY_ID && rivals.leaderOf(cityId) === PLAYER_COMPANY_ID) {
      toasts.show(strings.t('toast.rivalCampaign', { company: strings.rivalName(companyId), city: strings.cityName(cityId) }), 'warning');
    }
  });
  events.on('TenderPosted', ({ missionId, rivalId }) => {
    refreshHq();
    const tender = rivals.tenderFor(missionId);
    if (tender !== null && isDriving()) {
      toasts.show(strings.t('toast.tenderPosted', { route: routeText(strings, tender.contract), company: strings.rivalName(rivalId) }), 'info');
    }
  });
  events.on('TenderRivalArrived', ({ rivalId }) =>
    toasts.show(strings.t('toast.tenderRivalArrived', { company: strings.rivalName(rivalId) }), 'warning'),
  );
  events.on('TenderDecided', ({ won, rivalId, prize }) => {
    if (result.isOpen) {
      result.showTender(won, strings.rivalName(rivalId), prize);
    }
  });
  events.on('LeaderBonusPaid', ({ cityId, bonus }) => {
    if (result.isOpen) {
      result.showLeaderBonus(strings.cityName(cityId), bonus);
    }
  });
  // A purchase ends any preview (refreshHq), then the truck shows what was bought.
  for (const name of ['UpgradePurchased', 'VehiclePainted', 'ActiveVehicleChanged', 'LiveryChanged'] as const) {
    events.on(name, () => {
      refreshHq();
      showTruck();
      // The head office and a convoy's trucks wear the truck's colour.
      showHeadOffice();
    });
  }

  /** The showroom frames the truck beside the panel; on the road and behind the menus the view has the whole screen. */
  const frameShowroom = (): void => {
    const covered = hq.coveredShare();
    cameraRig.frameBeside(covered.right, covered.bottom);
  };
  /**
   * What shows over the world: on the road the controls, the HUD and the
   * company's buttons; with the panel open only the panel, and the truck in
   * its showroom light beside it; behind the main menu the circling camera.
   */
  const showHud = (): void => {
    const road = onRoad();
    touch.visible = road;
    hud.visible = road;
    minimap.visible = road;
    dock.visible = road;
    pauseMenu.buttonVisible = road && !result.isOpen && !dailyDialog.isOpen;
    lookAround.enabled = road;
    cameraRig.showcase = !road;
    showCamera(road);
    root.dataset.panel = hq.isOpen ? 'open' : 'none';
    frameShowroom();
  };
  const showState = (state: GameState): void => {
    root.dataset.gameState = state;
    const drivingNow = state === 'driving';
    screenWake.keepAwake = drivingNow;
    mainMenu.visible = state === 'mainMenu';
    if (state === 'mainMenu') {
      showMainMenu();
      showEarningsBoost();
    }
    if (!drivingNow) {
      goalsDialog.close();
      crateDialog.close();
      levelUpDialog.close();
      hq.close();
      toasts.clear();
    } else {
      // Into the game: straight ahead with the phone held level, in D.
      tilt.level();
      touch.gear = 'drive';
      if (tilt.status === 'locked') {
        toasts.show(strings.t('toast.tiltLocked'), 'info');
      }
    }
    showHud();
    if (drivingNow) {
      offerDailyReward();
      if (levelRewards.waitingLevel !== null) {
        toasts.show(strings.t('toast.levelReward', { level: company.level }), 'success');
      }
    } else if (dailyDialog.isOpen) {
      dailyDialog.close();
      paused = false;
    }
  };
  events.on('GameStateChanged', ({ previous, current }) => {
    if (previous === 'driving') {
      // Parked where it was left: the next drive starts from there, at rest, its indicators off.
      const { x, z, heading } = driving.vehicle;
      driving.placeTruck(x, z, heading);
      turnSignals.reset();
      horn.reset();
    }
    showState(current);
  });
  // The horn on the road: the people near it flinch and the animals startle; a company truck near it hoots back (a
  // driver of the company's own says so).
  events.on('HornSounded', ({ x, z }) => {
    pedestrians.startle(x, z);
    scenery.startle(x, z);
  });
  events.on('HornAnswered', ({ owner, key, x, z }) => {
    const vehicle = driving.vehicle;
    audio.hootBack(Math.hypot(x - vehicle.x, z - vehicle.z));
    if (owner === 'fleet') {
      toasts.show(strings.t('toast.hootBack', { driver: driverName(strings, { id: key }) }), 'info');
    }
  });
  // A convoy contract's truck left too far behind drives on alone: its bonus is lost.
  events.on('ConvoyTruckLost', ({ remaining }) => {
    toasts.show(
      remaining > 0 ? strings.t('toast.convoyTruckLost', { count: remaining, total: CONVOY_FOLLOW_GAPS.length }) : strings.t('toast.convoyLost'),
      'warning',
    );
  });
  root.dataset.missionState = 'none';
  root.dataset.vehicle = driving.definition.id;
  root.dataset.weather = weather.current.id;
  root.dataset.season = season.season;
  root.dataset.quality = quality;
  logger.info(`Graphics: ${quality}.`);
  showState(gameState.current);

  /** The player leaves for now (another tab, the app in the background): the truck waits, and the game saves. */
  const leave = (): void => {
    pause();
    session.save();
    keepClock();
  };
  /**
   * The player leaves the game, or comes back to it: the reminders the player asked for (ReminderService) are left with
   * the phone as they go, and taken back as they return. The Android app's pause and resume, and the page hidden and
   * shown, both say so: the reminders are set once however many do.
   */
  const away = (): void => {
    leave();
    void reminders.away();
  };
  const returned = (): void => {
    void reminders.back();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      away();
      audio.suspend();
    } else {
      returned();
      adaptiveResolution.restart();
      framePacing.restart();
      audio.resume();
      screenWake.resume();
    }
  });
  // The phone may take the GPU back (the WebGL context lost: memory ran low, the driver reset). three.js rebuilds
  // everything once it is returned; meanwhile the drive waits, paused and saved, under a note.
  const graphicsNotice = new GraphicsNotice(ui, strings);
  canvas.addEventListener('webglcontextlost', () => {
    leave();
    graphicsNotice.visible = true;
    root.dataset.graphics = 'lost';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    graphicsNotice.visible = false;
    root.dataset.graphics = 'restored';
  });
  // Sound may start once the page has been touched or typed on: a touch counts when the finger lifts. Starting it
  // earlier would only be refused, with a warning. iOS shares the motion sensor (tilt steering) only from a tap too.
  // A button pressed clicks (not the pedals, steering buttons or the horn: they are held; nor the indicators' switches:
  // their relay ticks).
  const unlockSound = (): void => {
    // Browsers without navigator.userActivation (older Safari and Firefox) get their chance at every gesture.
    if ((navigator.userActivation as UserActivation | undefined)?.hasBeenActive ?? true) {
      audio.unlock();
      tilt.unlock();
      radio.connect(audio.output);
    }
  };
  window.addEventListener('pointerup', unlockSound, { capture: true });
  window.addEventListener('keydown', unlockSound, { capture: true });
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button:not(.pedal, .horn-button, .steer-button, .signal-button, .hazard-button, .brake-switch--parking)') !== null) {
      audio.click();
    }
  });
  window.addEventListener('pagehide', () => session.save());

  /** Android's back button (backAction): false at the main menu, where it puts the app away. */
  const goBack = (): boolean => {
    const action = backAction({
      gameState: gameState.current,
      menuDialogOpen:
        whatsNew.isOpen ||
        settingsDialog.isOpen ||
        controlsDialog.isOpen ||
        newCompany.isOpen ||
        worldMap.isOpen ||
        goalsDialog.isOpen ||
        photoMode.isOpen ||
        yardJam.isOpen ||
        truckWash.isOpen,
      panelOpen: hq.isOpen,
      pauseMenuOpen: pauseMenu.isOpen,
      resultOpen: result.isOpen,
    });
    switch (action) {
      case 'closeDialog':
        if (photoMode.isOpen) {
          closePhoto();
          break;
        }
        if (yardJam.isOpen) {
          yardJam.close();
          releaseForPlace();
          break;
        }
        if (truckWash.isOpen) {
          truckWash.close();
          releaseForPlace();
          break;
        }
        if (goalsDialog.isOpen) {
          goalsDialog.close();
          break;
        }
        if (whatsNew.isOpen) {
          whatsNew.close();
          break;
        }
        settingsDialog.stepBack();
        controlsDialog.close();
        newCompany.close();
        closeMap();
        break;
      case 'closePanel':
        closePanel();
        break;
      case 'pause':
        pause();
        break;
      case 'resume':
        resume();
        break;
      case 'stay':
        break;
      case 'leaveApp':
        return false;
    }
    return true;
  };
  if (isNativeApp(window)) {
    import('./platform/native/capacitorShell')
      .then(({ capacitorShell }) => attachNativeApp(capacitorShell(), { back: goBack, leave: away, returned }))
      .catch((error: unknown) => logger.error('The app shell did not load.', error));
  }
  // Ads and purchases come up after the game has started (their SDKs load late): in the Android app, AdMob when this
  // build has ads (__ADS__) and Google Play; in the iPhone app, AdMob (its own ids, iosAdmob.ts, with the tracking
  // question) and the App Store; in a browser, simulated ones when the address asks for them.
  /** Settles once the ads have started (the consent form and the tracking question answered) or failed to. */
  let adsStarted: Promise<unknown> = Promise.resolve();
  if (isNativeApp(window)) {
    const iphone = platform === 'ios';
    if (iphone || __ADS__.mode !== 'off') {
      adsStarted = import('./platform/native/admobAds')
        .then(({ admobAds, TEST_AD_UNITS }) =>
          admobAds(
            iphone
              ? { rewarded: IOS_ADMOB.rewarded, interstitial: IOS_ADMOB.interstitial, testing: IOS_ADMOB_TESTING }
              : __ADS__.mode === 'live'
                ? { rewarded: __ADS__.rewarded, interstitial: __ADS__.interstitial, testing: false }
                : TEST_AD_UNITS,
            logger.withCategory('Ads'),
            (run, ms) => {
              const timer = window.setTimeout(run, ms);
              return () => window.clearTimeout(timer);
            },
            iphone,
          ),
        )
        .then((ads) => {
          monetization.attachAds(ads);
          showPurchaseOptions();
        })
        .catch((error: unknown) => logger.error('The ads did not start.', error));
    }
    import('./platform/native/inAppReview')
      .then(({ inAppReview }) => review.attach(inAppReview()))
      .catch((error: unknown) => logger.warn('The rating sheet did not load.', error));
    // Reminders: the phone's own notifications, left with the phone as the player goes, once they asked for them.
    import('./platform/native/localNotifications')
      .then(({ localNotifications }) => localNotifications(strings.t('reminder.channel'), iphone))
      .then(async (notifier) => {
        await reminders.attach(notifier, (reminder) => reminderText(strings, reminder), {
          title: strings.t('reminder.updated.title'),
          body: strings.t('reminder.updated.body'),
        });
        settingsDialog.showReminders(reminders.on);
      })
      .catch((error: unknown) => logger.warn('The reminders did not start.', error));
    if (iphone) {
      import('./platform/native/appStoreBilling')
        .then(({ appStoreBilling }) => appStoreBilling(logger.withCategory('Store')))
        .then(async (store) => {
          if (store !== null) {
            // A purchase made outside the purchase sheet (Ask to Buy, a payment checked later, a refund): read again.
            store.onChange(() => void monetization.readOwned());
            await monetization.attachStore(store);
            showPurchaseOptions();
          }
        })
        .catch((error: unknown) => logger.error('The store did not start.', error));
    } else {
      import('./platform/native/playBilling')
        .then(({ playBilling }) => playBilling(logger.withCategory('Store')))
        .then(async (store) => {
          if (store !== null) {
            await monetization.attachStore(store);
            showPurchaseOptions();
          }
        })
        .catch((error: unknown) => logger.error('The store did not start.', error));
    }
  } else {
    const simulated = requestedSimulations(query);
    if (simulated.ads) {
      import('./platform/browser/simulatedAds')
        .then(({ simulatedAds }) => {
          monetization.attachAds(simulatedAds(document));
          showPurchaseOptions();
        })
        .catch((error: unknown) => logger.error('The simulated ads did not load.', error));
    }
    if (simulated.store) {
      import('./platform/browser/simulatedStore')
        .then(async ({ simulatedStore }) => {
          await monetization.attachStore(simulatedStore(document, storage));
          showPurchaseOptions();
        })
        .catch((error: unknown) => logger.error('The simulated store did not load.', error));
    }
  }

  if (config.debug.showPerfOverlay) {
    // Debug: T parks the truck in the bay the mission needs next, Y at the first rest area, G at the nearest place to
    // visit; F runs the fleet and the rivals 10 minutes on.
    window.addEventListener('keydown', (event) => {
      if (event.repeat || !onRoad() || paused) {
        return;
      }
      if (coachLines.active) {
        // T: the coach at its next stop.
        const stop = coachLines.navTarget;
        if (event.code === 'KeyT' && stop !== null) {
          driving.placeTruck(stop.x, stop.z, stop.heading);
        }
        return;
      }
      if (otherVehicle()) {
        return;
      }
      if (event.code === 'KeyF') {
        fleet.update(FLEET_FAST_FORWARD_SECONDS);
        rivals.update(FLEET_FAST_FORWARD_SECONDS);
        return;
      }
      const target = missions.target;
      const restArea = driving.world.restAreas[0];
      /** A stadium's car park, between the road and the stands (its lot's middle is the pitch). */
      const stadiumCarPark = (lot: RectangleDefinition): RectangleDefinition => {
        const [x, z] = lotPoint(lot, lotBackSide(lot, driving.world), 0, -lot.widthMeters / 2 + 11);
        return { ...lot, x, z };
      };
      // G: the nearest place to visit.
      let nearestPlace = driving.world.places[0];
      for (const place of driving.world.places) {
        const distance = Math.hypot(place.lot.x - driving.vehicle.x, place.lot.z - driving.vehicle.z);
        if (distance < Math.hypot(nearestPlace!.lot.x - driving.vehicle.x, nearestPlace!.lot.z - driving.vehicle.z)) {
          nearestPlace = place;
        }
      }
      const spot =
        event.code === 'KeyT'
          ? target?.depot.bay
          : event.code === 'KeyY'
            ? restArea?.lot
            : event.code === 'KeyG'
              ? nearestPlace === undefined
                ? undefined
                : nearestPlace.kind === 'stadium'
                  ? stadiumCarPark(nearestPlace.lot)
                  : nearestPlace.lot
              : undefined;
      if (spot !== undefined) {
        const parked = bayParkingPose(spot, driving.definition.body, driving.definition.trailer);
        driving.placeTruck(parked.x, parked.z, parked.heading);
      }
    });
  }

  /** The rain's streaks and the power lines' wires are sized in pixels. */
  const fitPixelSizes = (): void => {
    const width = canvas.clientWidth * renderHost.pixelRatio;
    const height = canvas.clientHeight * renderHost.pixelRatio;
    rain.setViewport(width, height);
    snowfall.setViewport(width, height);
    scenery.setViewport(width, height);
  };
  const resize = (): void => {
    renderHost.setSize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
    fitPixelSizes();
    if (hq.isOpen) {
      frameShowroom();
    }
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  /** The keyboard and the touch controls together; tilt steering joins them in `driverInput`. */
  const controlsInput = createVehicleInput();
  const driverInput = createVehicleInput();
  /** What the cab's instruments read beyond the truck's motion, refreshed every frame (no allocation). */
  const dashboard = { fuelFraction: 1, clockMinutes: 0, drivePedal: 0, brakePedal: 0 };
  let menuFrames = 0;
  /** The last frame's own work on the main thread (AdaptiveResolution: slow frames that are the CPU's keep their pixels). */
  let lastFrameWorkSeconds = 0;
  /**
   * Real time and the main thread's own work since the last frame drawn: a frame waits while the GPU is behind
   * (RenderHost.gpuReady), so the frame rate and the pixels are measured from drawn frame to drawn frame.
   */
  let sinceDrawnSeconds = 0;
  let workSinceDrawnSeconds = 0;
  const pose = { x: 0, z: 0, heading: 0 };
  /** The ground under a race's rival cars, near the player's car's level (no allocation per frame). */
  const raceGround = (x: number, z: number): number => driving.world.groundAt(x, z, bodyPose.y);
  /** Where a tractor unit's semi-trailer stands between fixed steps (no allocation). */
  const trailerPose = createTrailerPose();
  /** How the truck's body stands between fixed steps (no allocation). */
  const bodyPose = createTruckPose();
  /** The truck's attitude as last shown (html[data-attitude]). */
  let shownAttitude = '';
  /** The truck as the towns' people see it coming, refreshed every frame (no allocation). */
  const truckNearby: TruckNearby = { x: 0, z: 0, heading: 0, speed: 0, rear: 0, front: 0, halfWidth: 0 };
  const loop = new GameLoop(
    animationFrameScheduler,
    new FixedTimestep(
      config.simulation.fixedStepSeconds,
      software ? Math.max(SOFTWARE_MAX_STEPS_PER_FRAME, config.simulation.maxStepsPerFrame) : config.simulation.maxStepsPerFrame,
    ),
    {
      fixedUpdate: (stepSeconds) => {
        if (paused || (hq.isOpen && worldHeld)) {
          return;
        }
        // Traffic moves first, so the truck collides with where it is now. It drives behind the menus and the
        // panel too, under the weather, while the truck waits.
        traffic.update(stepSeconds);
        timeOfDay.update(stepSeconds);
        season.update(stepSeconds);
        skyWonders.update(stepSeconds);
        roadDirt.update(stepSeconds);
        cityIncidents.update(stepSeconds);
        news.update();
        weather.update(stepSeconds);
        // The fleet's drivers and the rivals work on while the player is in the panel or the menus, and those near
        // the truck join the traffic.
        fleet.update(stepSeconds);
        rivals.update(stepSeconds);
        companyTraffic.update(stepSeconds);
        weeklyCup.update();
        roadPass.update();
        if (!onRoad()) {
          return;
        }
        combineVehicleInputs(controlsInput, keyboard.state, touch.state);
        combineVehicleInputs(driverInput, controlsInput, tilt.state);
        // A street race: the race car driven, the truck and its company's day waiting at the club.
        if (race.active) {
          race.update(stepSeconds, driverInput);
          if (race.active) {
            driving.step(stepSeconds, driverInput);
            horn.update(stepSeconds);
            crashes.update(stepSeconds);
          }
          return;
        }
        // A coach line's run: the coach driven through the towns' stops, the GPS leading to the next, the truck waiting.
        if (coachLines.active) {
          coachLines.update(stepSeconds, driverInput);
          if (coachLines.active) {
            driving.step(stepSeconds, driverInput);
            turnSignals.update(stepSeconds, driving.vehicle);
            horn.update(stepSeconds);
            crashes.update(stepSeconds);
            navigation.update(stepSeconds);
          }
          return;
        }
        // On foot, the controls walk the driver; the truck waits, its controls let go.
        onFoot.update(stepSeconds, driverInput);
        // Auto-drive's hands on the wheel (a firm touch of the driver's takes it back).
        autoDrive.update(stepSeconds, driverInput);
        driving.step(stepSeconds, driverInput);
        turnSignals.update(stepSeconds, driving.vehicle);
        horn.update(stepSeconds);
        // What the truck knocked over goes flying, and the debris tumbles on.
        crashes.update(stepSeconds);
        missions.update(stepSeconds);
        navigation.update(stepSeconds);
        fuel.update();
        session.update(stepSeconds);
        career.update(stepSeconds);
        roadEvents.update(stepSeconds);
        places.update();
        // A convoy contract's own trucks follow the truck: no other convoy sets off meanwhile (one under way drives on).
        if (convoy.active || missions.convoy === null) {
          convoy.update(stepSeconds);
        }
        hitchhikers.update(stepSeconds);
      },
      frameUpdate: (deltaSeconds, alpha) => {
        const workStarted = performance.now();
        // After a big crash, game time runs slow a moment (the frame's time is game time: back to real time here).
        loop.timeScale = slowMotion.active ? slowMotion.update(deltaSeconds / Math.max(0.05, loop.timeScale)) : 1;
        const simulating = onRoad() && !paused;
        const worldStill = paused || (hq.isOpen && worldHeld);
        touch.update(deltaSeconds);
        tilt.update(deltaSeconds);
        const vehicle = driving.vehicle;
        // Standing still, show the current pose: interpolating would rock the truck between two steps.
        interpolatePose(pose, driving.previousPose, vehicle, simulating ? alpha : 1);
        interpolateBodyPose(bodyPose, driving.previousPose, vehicle, simulating ? alpha : 1);
        // The semi-trailer where it stands, for the model of the truck driven (another model shown stands straight).
        const trailer = driving.trailer;
        let shownTrailer: TrailerPose | null = null;
        if (trailer !== null && driving.previousTrailer !== null && truck.definition.id === driving.definition.id) {
          interpolatePose(trailerPose, driving.previousTrailer, trailer, simulating ? alpha : 1);
          trailerPose.y = trailer.y;
          trailerPose.grade = trailer.grade;
          shownTrailer = trailerPose;
        }
        if (menuPreview !== null && gameState.current === 'mainMenu') {
          shownTrailer = null;
          // Behind the main menu, the truck stands, level, where the drive would start.
          pose.x = menuPreview.x;
          pose.z = menuPreview.z;
          pose.heading = menuPreview.heading;
          bodyPose.bank = 0;
          bodyPose.tilt = 0;
          bodyPose.rise = 0;
          bodyPose.lean = 0;
          bodyPose.dip = 0;
        }
        if (vehicle.attitude !== shownAttitude) {
          shownAttitude = vehicle.attitude;
          root.dataset.attitude = shownAttitude;
        }
        roadFurniture.update(pose.x, pose.z, pose.heading);
        // The sky: the time of day's look with the weather's over it. Its lamps light up at dusk and in the rain.
        mixWeather(weather.previous.look, weather.current.look, weather.blend, weatherLook);
        composeSky(
          clearDay,
          timeOfDay.twilight.look,
          timeOfDay.nightLook.look,
          timeOfDay.weights,
          timeOfDay.sunUp,
          // In an eclipse of the moon the earth's shadow takes its light.
          timeOfDay.moonlit * eclipseMoonlight(skyWonders.eclipse),
          weatherLook,
          skyLook,
        );
        // In an eclipse of the sun the day darkens, to a deep twilight with the lamps lit at totality.
        eclipseSky(skyLook, skyWonders.eclipse);
        const lamps = skyLook.lamps;
        // The roads stay wet a while after the rain: they shine, and a low sun shows a rainbow in the drops still about.
        const wetness = keptWetness ?? weather.wetness;
        showDaylight();
        track.setLamps(lamps);
        track.setWetness(wetness);
        track.setRain(weather.rain);
        track.update(paused ? 0 : deltaSeconds);
        roadFurniture.setLamps(lamps);
        streetLamps.setLamps(lamps);
        citySigns.setLamps(lamps);
        signBoards.setLamps(lamps);
        windTurbines.setLamps(lamps);
        suspensionBridges.setLamps(lamps);
        windTurbines.update(paused ? 0 : deltaSeconds);
        // The towns' people: fewer out at night and in the rain, their umbrellas up when it rains.
        const night = timeOfDay.weights.night + 0.4 * timeOfDay.weights.twilight;
        // They jump out of the truck's way.
        const footprint = driving.footprint;
        truckNearby.x = pose.x;
        truckNearby.z = pose.z;
        truckNearby.heading = pose.heading;
        truckNearby.speed = vehicle.speed;
        truckNearby.rear = footprint.offsets[0]! - footprint.radius;
        truckNearby.front = footprint.offsets[footprint.offsets.length - 1]! + footprint.radius;
        truckNearby.halfWidth = footprint.radius;
        pedestrians.update(
          paused ? 0 : deltaSeconds,
          renderHost.camera.position,
          (1 - 0.7 * night) * (1 - 0.45 * weather.rain),
          Math.min(1, Math.max(0, (weather.rain - 0.1) / 0.3)),
          truckNearby,
        );
        scenery.update(paused ? 0 : deltaSeconds);
        cloudShadows.drift(paused ? 0 : deltaSeconds);
        harbour?.setLamps(lamps);
        harbour?.update(paused ? 0 : deltaSeconds);
        seaView?.update(paused ? 0 : deltaSeconds);
        riverView?.update(paused ? 0 : deltaSeconds);
        parkView?.update(paused ? 0 : deltaSeconds);
        birds.update(paused ? 0 : deltaSeconds, lamps, weather.rain);
        cityLife.update(paused ? 0 : deltaSeconds, renderHost.camera, lamps, cityIncidents, renderHost.renderer.domElement.height);
        roadEventsView.setWorld(driving.world);
        roadEventsView.update(paused ? 0 : deltaSeconds, roadEvents, lamps, convoy, missions.convoy);
        hitchhikerView.setWorld(driving.world);
        hitchhikerView.update(hitchhikers);
        if (cityLife.sounds.bursts > 0) {
          audio.firework(cityLife.sounds.burstMeters, FIREWORK_RISE_SECONDS);
        }
        tractors.update(
          paused ? 0 : deltaSeconds,
          renderHost.camera.position.x,
          renderHost.camera.position.z,
          lamps < 0.5 && weather.rain < 0.3 && season.season !== 'winter',
        );
        trafficView.setLamps(lamps);
        truck.setLamps(lamps);
        truck.setDirt(keptDirt ?? roadDirt.dirt);
        truck.setIndicators(turnSignals.leftLit, turnSignals.rightLit);
        // The wipers sweep the snow off the glass too.
        truck.setRain(Math.max(weather.rain, weather.snow * 0.35));
        // The pedals as the truck reads them (VehicleDynamics): on auto they swap roles in reverse.
        const reversing = vehicle.gear < 0;
        dashboard.fuelFraction = fuel.fraction;
        dashboard.clockMinutes = timeOfDay.minutes;
        dashboard.drivePedal = drivePedalOf(driverInput.throttle, driverInput.brake, driverInput.lever, reversing);
        dashboard.brakePedal = brakePedalOf(driverInput.throttle, driverInput.brake, driverInput.lever, reversing);
        truck.setDashboard(dashboard);
        truck.setNavigation(minimap.picture, minimap.paintCount);
        truck.setBuild(driving.build);
        // Racing, the truck stands where it waits at the club; the race cars are drawn instead.
        const parkedTruck = driving.parkedTruck;
        if (parkedTruck !== null) {
          truck.update(parkedTruck, parkedTruck, 0, parkedTruck, driving.parkedTrailer);
        } else {
          truck.update(pose, vehicle, simulating ? deltaSeconds : 0, bodyPose, shownTrailer);
        }
        raceCars.update(driving.racing && race.active, pose, bodyPose, race, raceGround, RACE_CAR.body.wheelbaseMeters);
        raceHud.update(deltaSeconds);
        coachView.update(
          coachLines,
          pose,
          bodyPose,
          COACH.body.wheelbaseMeters,
          raceGround,
          renderHost.camera.position.x,
          renderHost.camera.position.z,
          deltaSeconds,
        );
        coachHud.update(deltaSeconds);
        cameraRig.setTrailerPose(shownTrailer);
        // What was knocked over leaves its place; it and the wrecks tumble about, between steps like the truck.
        const world = driving.world;
        streetLamps.showKnocked(world.knocked, world.knockVersion);
        streetLamps.updateShadows();
        farmland.showKnocked(world.knocked, world.knockVersion);
        scenery.showKnocked(world.knocked, world.knockVersion);
        const debris = crashes.simulation;
        const debrisAlpha = simulating ? alpha : 1;
        streetLamps.drawDebris(debris, debrisAlpha);
        farmland.drawDebris(debris, debrisAlpha);
        scenery.drawDebris(debris, debrisAlpha);
        trafficView.update(traffic.simulation, worldStill ? 1 : alpha, debris, crashes);
        trafficSignals?.update(traffic.simulation?.signalSeconds ?? 0);
        gpsRoute.update(vehicle.x, vehicle.z, vehicle.heading, driving.world.roads);
        const vehicles = traffic.simulation?.vehicleCount ?? 0;
        if (vehicles !== shownTraffic) {
          shownTraffic = vehicles;
          root.dataset.traffic = String(vehicles);
        }
        const companyTrucks = companyTraffic.inTraffic;
        if (companyTrucks !== shownCompanyTrucks) {
          shownCompanyTrucks = companyTrucks;
          root.dataset.companyTrucks = String(companyTrucks);
        }
        if (photoMode.isOpen) {
          photoCamera.apply(renderHost.camera, pose);
        } else {
          lookAround.update(deltaSeconds);
          cameraRig.look(lookAround.yaw, lookAround.pitch);
          // Over, the cameras on the truck give way to the chase camera; back on its wheels, they come back.
          cameraRig.setBuild(driving.build);
          cameraRig.setOverturned(vehicle.attitude === 'overturned');
          if (cameraRig.shownMode !== root.dataset.camera) {
            showCamera(onRoad());
          }
          if (onFoot.active) {
            // On foot: the camera over the driver's shoulder, the driver drawn where they walk between the steps.
            const walker = onFoot.walker;
            const from = onFoot.previous;
            const t = simulating ? alpha : 1;
            const footX = from.x + (walker.x - from.x) * t;
            const footZ = from.z + (walker.z - from.z) * t;
            const footHeading = from.heading + (walker.heading - from.heading) * t;
            const footY = driving.world.groundAt(footX, footZ, bodyPose.y);
            driverFigure.update(true, footX, footY, footZ, footHeading, walker.cycle, Math.min(1, Math.abs(walker.speed) / 1.2), weather.rain > 0.25 ? 1 : 0);
            cameraRig.followOnFoot(footX, footY, footZ, footHeading, deltaSeconds);
          } else {
            driverFigure.update(false, 0, 0, 0, 0, 0, 0, 0);
            cameraRig.update(pose, vehicle, deltaSeconds, bodyPose);
          }
        }
        lampLighting.setWetness(wetness);
        lampLighting.update(truck, trafficView, renderHost.camera, lamps);
        // The land turns to the season (over a moment, even paused: a season picked in Settings shows behind them),
        // and the snow lies as the weather says.
        seasonShading.setSeason(season.season);
        seasonShading.update(deltaSeconds, weather.snowCover, renderHost.camera);
        mirroredSources[0] = truck;
        wetReflections?.update(renderHost.camera, wetness, weather.rain, lamps, paused ? 0 : deltaSeconds, mirroredSources);
        // Paused, no new strike: a flash under way still dies away. Half the strikes land where the camera looks
        // (its world matrix's -Z column).
        const look = renderHost.camera.matrixWorld.elements;
        const strike = storm.update(deltaSeconds, paused ? 0 : weather.rain, Math.atan2(-look[8]!, -look[10]!));
        if (strike !== null) {
          lightning.strike(strike, renderHost.camera.position);
          audio.thunder(strike.distanceMeters);
        }
        lightning.update(storm.flash, renderHost.camera.position);
        environment.setLightning(storm.flash);
        environment.setWetness(wetness);
        // Mist lies in the morning after a clear night, thicker after rain, and lifts as the sun climbs.
        const mist =
          keptMist ?? morningMist(timeOfDay.sunElevationDegrees, timeOfDay.sunRising, weather.rain, skyLook.cloudCover, wetness);
        environment.setMist(mist);
        showMist(mist);
        environment.setAurora(skyWonders.aurora);
        environment.setEclipse(skyWonders.eclipse);
        environment.applySky(skyLook, timeOfDay, prelit);
        cloudShadows.setClouds(skyLook.cloudCover, environment.sunShare);
        environment.update(renderHost.camera.position, paused ? 0 : deltaSeconds);
        shootingStars.update(paused ? 0 : deltaSeconds, renderHost.camera, environment.starLevel);
        // The sky's wonders count as the player sees them on the road (not behind the panel or a pause).
        const watchingSky = isDriving() && !paused && !hq.isOpen;
        skyWonders.observe('aurora', environment.auroraShown > AURORA_SEEN, watchingSky);
        skyWonders.observe('rainbow', environment.rainbowShown > RAINBOW_SEEN, watchingSky);
        skyWonders.observe('meteor', shootingStars.streaking, watchingSky);
        const eclipseKind = skyWonders.eclipse.kind;
        skyWonders.observe('solarEclipse', eclipseKind === 'solar' && environment.eclipseShown > ECLIPSE_SEEN, watchingSky);
        skyWonders.observe('lunarEclipse', eclipseKind === 'lunar' && environment.eclipseShown > ECLIPSE_SEEN, watchingSky);
        environment.focusShadows(pose.x, pose.z);
        const eye = renderHost.camera.position;
        // What lies far off in the haze is not drawn, nor whole tiles out of view (but where the sun's shadow map
        // is drawn: a tile out of view can cast a shadow into it).
        const eyeView = renderHost.currentView();
        const view = renderHost.shadowsOn ? null : eyeView;
        track.showAround(eye.x, eye.z, view, eyeView);
        scenery.showAround(eye.x, eye.z, view, eyeView);
        roadFurniture.showAround(eye.x, eye.z, view, eyeView);
        streetLamps.showAround(eye.x, eye.z);
        trafficSignals?.showAround(eye.x, eye.z);
        farmland.showAround(eye.x, eye.z);
        parkView?.showAround(eye.x, eye.z);
        roadEventsView.showAround(eye.x, eye.z, view, eyeView);
        roadside.update(eye.x, eye.z, paused ? 0 : deltaSeconds);
        // On a map's hills the drops fall round the camera from the ground under it (at the truck's level: a deck).
        const fallsFrom = driving.world.flat ? 0 : Math.min(eye.y - 1, driving.world.groundAt(eye.x, eye.z, bodyPose.y + 1));
        rain.update(paused ? 0 : deltaSeconds, eye.x, eye.z, weather.rain, fallsFrom);
        snowfall.update(paused ? 0 : deltaSeconds, eye.x, eye.z, weather.snow, fallsFrom);
        // Exhaust, dust and spray. In reverse the pedals swap roles (VehicleDynamics): the brake pedal drives.
        effectsState.driving = simulating;
        effectsState.engineRunning = driving.isEngineRunning;
        effectsState.engineRpm = vehicle.engineRpm;
        effectsState.idleRpm = driving.definition.powertrain.idleRpm;
        effectsState.maxRpm = driving.definition.powertrain.maxRpm;
        effectsState.drivePedal = dashboard.drivePedal;
        effectsState.speed = vehicle.speed;
        effectsState.heading = pose.heading;
        effectsState.offRoad = driving.surface.name === 'grass';
        effectsState.wetness = wetness;
        truckEffects.update(paused ? 0 : deltaSeconds, truck, effectsState, renderHost.camera);
        // Over and sliding on its body: sparks off the road, dust off the grass.
        if (vehicle.attitude === 'overturned' && !paused) {
          const along = vehicle.heading;
          const ahead = driving.build.cogAhead;
          const slideX = vehicle.speed * Math.sin(along) + vehicle.slipSpeed * Math.cos(along);
          const slideZ = vehicle.speed * Math.cos(along) - vehicle.slipSpeed * Math.sin(along);
          crashEffects.scrape(
            pose.x + Math.sin(along) * ahead,
            pose.z + Math.cos(along) * ahead,
            along,
            driving.build.halfLength * 0.8,
            Math.hypot(slideX, slideZ),
            Math.atan2(slideX, slideZ),
            driving.surface.name === 'asphalt',
            deltaSeconds,
          );
        }
        crashEffects.update(paused ? 0 : deltaSeconds, renderHost.camera);
        depots.update(deltaSeconds, renderHost.camera.position.x, renderHost.camera.position.z);
        headOffice?.showAround(renderHost.camera.position.x, renderHost.camera.position.z);
        placesView.showAround(renderHost.camera.position.x, renderHost.camera.position.z);
        hud.update(deltaSeconds);
        minimap.update(deltaSeconds);
        const clockMinute = Math.floor(timeOfDay.minutes);
        if (clockMinute !== shownClockMinute) {
          shownClockMinute = clockMinute;
          minimap.showClock(formatClock(clockMinute));
        }
        sinceClockKept += deltaSeconds;
        if (sinceClockKept > CLOCK_KEEP_SECONDS) {
          sinceClockKept = 0;
          keepClock();
        }
        sinceHqTick += deltaSeconds;
        if (sinceHqTick > HQ_TICK_SECONDS) {
          sinceHqTick = 0;
          hq.tick();
        }
        worldMap.frame();
        restArea.visible = simulating && !otherVehicle() && !onFoot.active;
        restArea.update();
        placePanel.visible = simulating && !otherVehicle() && !onFoot.active;
        onFootButton.visible = simulating && !otherVehicle();
        onFootButton.update(deltaSeconds);
        placePanel.update();
        ferry.visible = simulating && !otherVehicle() && !onFoot.active;
        ferry.update();
        // Up on two wheels: a warning. Over, and about at rest: a way back onto its wheels.
        const sliding = Math.hypot(vehicle.speed, vehicle.slipSpeed);
        rollover.visible = simulating;
        rollover.update(vehicle.attitude, sliding, vehicle.bank);
        roadAlert.visible = simulating;
        radio.playing = onRoad() && !paused;
        radioButton.visible = onRoad() && !paused;
        roadAlert.show(
          roadEvents.workZoneLimitKmh,
          roadEvents.cameraAheadLimitKmh,
          roadEvents.cameraAheadMeters,
          roadEvents.cameraAheadIsWorks,
        );
        roadAlert.showConvoy(convoy.active, convoy.riding, convoy.riding ? convoy.riddenMetersSoFar : convoy.distanceMeters);
        hitchChip.visible = simulating && !otherVehicle();
        hitchChip.show(hitchhikers.stage, hitchhikers.destination?.cityId ?? null, hitchhikers.distanceMeters);
        if (root.dataset.hitchhiker !== hitchhikers.stage) {
          root.dataset.hitchhiker = hitchhikers.stage;
        }
        const stranded = roadEvents.stranded === null ? 'none' : 'waiting';
        if (root.dataset.stranded !== stranded) {
          root.dataset.stranded = stranded;
        }
        const tutorialStep = tutorial.step;
        const tutorialAt = hintPlace();
        tutorialHint.show(tutorialAt !== null && tutorialShows(tutorialStep, tutorialAt) ? tutorialStep : null, tutorialAt);
        dock.busy = missions.active !== null;
        toasts.update(deltaSeconds);
        // Slow frames on the road: fewer pixels (the rain's streaks and the wires keep their width in pixels). The menus,
        // drawn at half rate, are no measure.
        // At 120 Hz and more the sun's shadows are drawn every other frame: still 60 times a second or more.
        renderHost.shadowsEveryOtherFrame = adaptiveResolution.targetFps >= 120;
        // Measured in real time: a moment of slow motion's short game frames are not a quicker screen.
        sinceDrawnSeconds += loop.realFrameSeconds;
        workSinceDrawnSeconds += lastFrameWorkSeconds;
        // Behind the menus, the panel and the pause menu the scene is a backdrop: every other frame is enough, and
        // saves the battery. The full map hides it all.
        // Photo mode is the picture itself: every frame.
        menuFrames = (onRoad() && !paused) || photoMode.isOpen ? 0 : menuFrames + 1;
        // A frame is drawn once the GPU is done with the one before last (RenderHost.gpuReady): a weak phone's GPU
        // handed frames faster than it draws them queues them up, Android's own drawing waits behind them, and a touch
        // meanwhile goes unanswered (Play's ANRs). Meanwhile the game runs on; only the picture waits.
        const draw = (menuFrames & 1) === 0 && !worldMap.isOpen && renderHost.gpuReady(sinceDrawnSeconds);
        if (draw) {
          // Frames on the road the phone cannot show as fast as its screen are capped evenly (FramePacing); the
          // dynamic resolution then aims at the rate paced at. Both count the frames drawn.
          if (simulating && framePacing.frame(sinceDrawnSeconds, loop.screenFrameSeconds)) {
            loop.maxFramesPerSecond = framePacing.cap;
            adaptiveResolution.setFrameCap(framePacing.steadyCap);
          }
          if (simulating && adaptiveResolution.frame(sinceDrawnSeconds, workSinceDrawnSeconds)) {
            renderHost.setResolutionScale(adaptiveResolution.scale);
            fitPixelSizes();
          }
          renderHost.setGrade(environment.grade);
          renderHost.setSun(environment.sunTowards, environment.sunGlare, environment.sunShafts);
          renderHost.render();
        }
        touch.showTelemetry(metersPerSecondToKmh(vehicle.speed), vehicle.gear, deltaSeconds);
        touch.showCondition(fuel.fraction, fuel.isLow, damage.damage);
        touch.showSignals(turnSignals.mode, turnSignals.leftLit, turnSignals.rightLit);
        if (turnSignals.leftLit || turnSignals.rightLit) {
          if (!relayLit) {
            relayLit = true;
            audio.relay(true);
          }
        } else if (relayLit) {
          relayLit = false;
          audio.relay(false);
        }
        touch.showBrakes(driving.parkingBrake, driving.engineBrake, vehicle.engineBraking > ENGINE_BRAKE_SHOWN_FROM);
        sinceParkingBrakeHintSeconds += deltaSeconds;
        gasAgainstParkingBrakeSeconds =
          simulating && driving.parkingBrake && driverInput.throttle > 0.5 && Math.abs(vehicle.speed) < 0.3
            ? gasAgainstParkingBrakeSeconds + deltaSeconds
            : 0;
        if (gasAgainstParkingBrakeSeconds > PARKING_BRAKE_HINT_AFTER_SECONDS && sinceParkingBrakeHintSeconds > PARKING_BRAKE_HINT_EVERY_SECONDS) {
          sinceParkingBrakeHintSeconds = 0;
          toasts.show(strings.t('toast.parkingBrakeOn'), 'warning');
        }
        soundState.driving = simulating;
        soundState.engineRunning = driving.isEngineRunning;
        soundState.engineRpm = vehicle.engineRpm;
        soundState.idleRpm = driving.definition.powertrain.idleRpm;
        soundState.maxRpm = driving.definition.powertrain.maxRpm;
        soundState.engineLoad = dashboard.drivePedal * vehicle.driveEngagement;
        soundState.brakePedal = dashboard.brakePedal;
        soundState.reversing = reversing;
        soundState.speed = vehicle.speed;
        soundState.rain = weather.rain;
        soundState.sirenMeters = cityLife.sounds.sirenMeters;
        audio.update(soundState);
        if (audio.status !== shownSound) {
          shownSound = audio.status;
          root.dataset.sound = shownSound;
        }
        if (draw) {
          if (perfOverlay.visible) {
            perfOverlay.frame(
              sinceDrawnSeconds,
              renderHost.renderStats,
              renderHost.pixelRatio,
              pose,
              framePacing.paced ? framePacing.steadyCap : 0,
              renderHost.framesHeldBack,
            );
          }
          sinceDrawnSeconds = 0;
          workSinceDrawnSeconds = 0;
        }
        lastFrameWorkSeconds = (performance.now() - workStarted) / 1000;
      },
      onError: (error) => {
        logger.error('The game loop stopped.', error);
        root.dataset.bootState = 'error';
        showFatalError(document, fatalText(strings, error), error);
      },
    },
    {
      maxFrameDeltaSeconds: config.simulation.maxFrameDeltaSeconds,
      maxSimulationDeltaSeconds: software
        ? Math.max(SOFTWARE_MAX_SIMULATION_DELTA_SECONDS, config.simulation.maxFrameDeltaSeconds)
        : config.simulation.maxFrameDeltaSeconds,
    },
  );
  /**
   * The player's frame rate (Settings): the loop's cap (none for `max`) and the dynamic resolution's target under it;
   * in the Android app the screen's refresh rate asked for too, the fastest its screen has for `max` (90, 120 Hz…),
   * 60 Hz otherwise (30 frames a second on a 60 Hz screen: every other one). The iPhone app has no such plugin: its
   * web view draws at up to 60 frames a second.
   */
  const applyFrameRate = (choice: FrameRateChoice): void => {
    const cap = frameRateCap(choice);
    // The most the frames are paced at (FramePacing): fewer where the phone cannot keep up.
    framePacing.setCeiling(cap);
    loop.maxFramesPerSecond = framePacing.cap;
    adaptiveResolution.setFrameCap(framePacing.steadyCap);
    if (isNativeApp(window) && platform !== 'ios') {
      void import('./platform/native/displayRate').then(({ preferRefreshRate }) => preferRefreshRate(cap === 0 ? 240 : 60));
    }
  };
  // Every view is in the scene: the rest of it shaded, and its shaders compiled now, behind the menu, not on the road.
  shadeScene();
  if (gradualCompile) {
    await renderHost.precompileGradually(afterNextFrame);
  } else {
    renderHost.precompile();
  }
  renderHost.readPrograms();
  applyFrameRate(settings.frameRate);
  loop.start();
  root.dataset.bootState = 'ready';
  // Asked by the last page: go on with the company that crossed to this region, or found the one named.
  if (pendingBoot?.continueCompany === true) {
    const continued = session.continueGame();
    if (continued.ok) {
      enterCompany();
      toasts.show(strings.t('ferry.arrived', { region: strings.t(`region.${driving.world.id}.name`) }), 'success');
    }
    arrivingCrossing?.hide();
  } else if (pendingBoot?.newCompany !== undefined) {
    const founded = session.startNewGame(pendingBoot.newCompany.name, pendingBoot.newCompany.startId, driving.world.id);
    if (founded.ok) {
      enterCompany();
    }
  }
  // An update's notes, once, at the main menu, to a player who played before; a new player's first build is noted
  // without them, so the next update's are shown (whatsNew.ts). A development build notes nothing.
  if (gameState.current === 'mainMenu' && notesToShow(__APP_BUILD__, settings.seenNotesBuild, session.hasSavedGame(), query.get('news') === '1')) {
    openWhatsNew();
  }
  if (__APP_BUILD__ !== DEVELOPMENT_BUILD && settings.seenNotesBuild !== __APP_BUILD__) {
    settings = { ...settings, seenNotesBuild: __APP_BUILD__ };
    saveSettings(storage, settings);
  }
  // The App Review video's build only (__DEMO_TOUR__ is false in every other): a tour plays the game from here.
  if (__DEMO_TOUR__) {
    void runDemoTour({ ads: adsStarted, driving, navigation, traffic, missions, speedLimitsKmh: config.traffic.speedLimitsKmh });
  }
}

/** Resolves once the next frame is drawn, or after a moment where none is (a hidden page draws no frames). */
function afterNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    const fallback = setTimeout(resolve, 100);
    requestAnimationFrame(() => {
      clearTimeout(fallback);
      setTimeout(resolve, 0);
    });
  });
}

/** The error screen's words: a device that cannot draw the game is told so; anything else is a crash, the save kept. */
function fatalText(strings: Strings, error: unknown): FatalErrorText {
  // three.js: "Error creating WebGL context."
  const noWebgl = error instanceof Error && /webgl/i.test(error.message);
  return {
    title: strings.t('crash.title'),
    // On an iPhone (or with `?ios`), the words for its software rather than Android's web view.
    note: strings.t(noWebgl ? (appPlatform(window, window.location.search) === 'ios' ? 'boot.noWebgl.ios' : 'boot.noWebgl') : 'crash.note'),
    restart: strings.t('crash.restart'),
  };
}

/**
 * In the Android app, the files Android's backup keeps for the player (the cloud save): on a new phone or a reinstall
 * with no company yet, they bring the company and the settings back before anything reads them. Null in a browser,
 * or when the files cannot be reached.
 */
async function cloudSaveFiles(): Promise<MirrorFiles | null> {
  if (!isNativeApp(window)) {
    return null;
  }
  const local = browserStorage(window);
  if (!local.persistent) {
    return null;
  }
  try {
    const { capacitorMirrorFiles } = await import('./platform/native/capacitorMirrorFiles');
    const restored = await restoreMirror(local.storage, capacitorMirrorFiles);
    if (restored.length > 0) {
      console.info(`Brought back from the cloud save: ${restored.join(', ')}.`);
    }
    return capacitorMirrorFiles;
  } catch (error) {
    console.warn('The cloud save could not be reached.', error);
    return null;
  }
}

/**
 * The language first (`?lang=`, the player's setting, the device's), so a
 * failure at boot is told in it too; its table loads with its own chunk,
 * English should that fail. Then the game.
 */
async function boot(): Promise<void> {
  const mirrorFiles = await cloudSaveFiles();
  // The App Review video's build: a first start draws at the low preset (the simulator draws slowly), as a player
  // could pick in Settings. Every other build leaves the settings alone.
  if (__DEMO_TOUR__) {
    const { storage } = browserStorage(window);
    if (storage.getItem(SETTINGS_KEY) === null) {
      saveSettings(storage, { ...loadSettings(storage), quality: 'low' });
    }
  }
  // Older WebViews may only have navigator.language.
  const language = chooseLanguage(
    new URLSearchParams(window.location.search).get('lang'),
    navigator.languages ?? [navigator.language],
    loadSettings(browserStorage(window).storage).language,
  );
  document.documentElement.lang = language;
  let strings = stringsFor('en');
  try {
    strings = await loadStrings(language).catch((error: unknown) => {
      console.warn(`The ${language} text did not load: the game speaks English.`, error);
      return stringsFor('en');
    });
    document.documentElement.lang = strings.language;
    await start(strings, mirrorFiles);
  } catch (error) {
    console.error(error);
    document.documentElement.dataset.bootState = 'error';
    showFatalError(document, fatalText(strings, error), error);
  }
}

document.documentElement.dataset.bootState = 'booting';
void boot();

/** Where the coast meets the map's north and south edges, the westernmost; with no sea, far west of the map. */
function coastAtEdges(world: DrivingWorld): number {
  const shoreline = world.sea?.shoreline;
  if (shoreline === undefined || shoreline.length === 0) {
    return -world.halfSizeMeters * 3;
  }
  return Math.min(shoreline[0]![0], shoreline[shoreline.length - 1]![0]);
}
