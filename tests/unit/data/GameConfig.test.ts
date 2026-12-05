import { describe, expect, it } from 'vitest';
import {
  applyQualityPreset,
  DEFAULT_GAME_CONFIG,
  QUALITY_LEVELS,
  QUALITY_PRESETS,
  validateGameConfig,
  type GameConfig,
} from '../../../src/data/config/GameConfig';
import { ContentCatalog } from '../../../src/data/ContentCatalog';
import { GAME_CONTENT } from '../../../src/data/content';

const catalog = ContentCatalog.create(GAME_CONTENT);

function withChanges(changes: {
  simulation?: Partial<GameConfig['simulation']>;
  missions?: Partial<GameConfig['missions']>;
  newGame?: Partial<GameConfig['newGame']>;
}): GameConfig {
  return {
    ...DEFAULT_GAME_CONFIG,
    simulation: { ...DEFAULT_GAME_CONFIG.simulation, ...changes.simulation },
    missions: { ...DEFAULT_GAME_CONFIG.missions, ...changes.missions },
    newGame: { ...DEFAULT_GAME_CONFIG.newGame, ...changes.newGame },
  };
}

describe('GameConfig', () => {
  it('ships a default config that is valid for the built-in content', () => {
    expect(validateGameConfig(DEFAULT_GAME_CONFIG, catalog)).toEqual([]);
  });

  it('is frozen, so no code can change the defaults at runtime', () => {
    expect(Object.isFrozen(DEFAULT_GAME_CONFIG)).toBe(true);
    expect(Object.isFrozen(DEFAULT_GAME_CONFIG.newGame)).toBe(true);
  });

  it('reports a starting vehicle that does not exist', () => {
    const config = withChanges({ newGame: { startingVehicleId: 'ghost_truck' } });

    expect(validateGameConfig(config, catalog)).toEqual([
      { path: 'newGame.startingVehicleId', message: 'unknown vehicle "ghost_truck"' },
    ]);
  });

  it('reports out-of-range values', () => {
    const config = withChanges({
      simulation: { fixedStepSeconds: 0, maxStepsPerFrame: 0 },
      missions: { loadingSeconds: 0, dailyContracts: { count: 2.5, refreshHours: 0 } },
      newGame: { startingCredits: -100 },
    });

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'simulation.fixedStepSeconds',
      'simulation.maxStepsPerFrame',
      'missions.loadingSeconds',
      'missions.dailyContracts.count',
      'missions.dailyContracts.refreshHours',
      'newGame.startingCredits',
    ]);
  });

  it('checks prices, fuel tuning and the company levels', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      economy: { fuelPricePerLiter: 0, roadsideFuelPriceFactor: 0.5, fullRepairShare: 1.5 },
      fuel: { consumptionScale: -1, lowFuelFraction: 2 },
      company: {
        levelXp: [100, 50, 60, 70, 80, 90, 100, 110, 120, 130],
        levelRewards: DEFAULT_GAME_CONFIG.company.levelRewards,
        rentCapHours: 0,
      },
    };

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'economy.fuelPricePerLiter',
      'economy.roadsideFuelPriceFactor',
      'economy.fullRepairShare',
      'fuel.consumptionScale',
      'fuel.lowFuelFraction',
      'company.levelXp',
      'company.rentCapHours',
    ]);
  });

  it('checks the reminders: days after leaving, rising, and an evening after the morning', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      reminders: { dailyRewardDays: [3, 1], earliestHour: 21, latestHour: 10, freeCrateMinHours: 0 },
    };

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'reminders.dailyRewardDays',
      'reminders.latestHour',
      'reminders.freeCrateMinHours',
    ]);
  });

  it('reports contracts, trucks, upgrades, drivers and facilities locked behind a company level that does not exist', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      company: { levelXp: [0, 1000], levelRewards: DEFAULT_GAME_CONFIG.company.levelRewards.slice(0, 1), rentCapHours: 8 },
      fleet: { ...DEFAULT_GAME_CONFIG.fleet, garageSlots: [2, 3] },
    };
    const beyondLevel2 = (level: number | undefined): boolean => (level ?? 1) > 2;

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      ...GAME_CONTENT.missions.flatMap((mission, index) =>
        beyondLevel2(mission.requiredCompanyLevel) ? [`content.missions[${index}].requiredCompanyLevel`] : [],
      ),
      ...GAME_CONTENT.vehicles.flatMap((vehicle, index) =>
        beyondLevel2(vehicle.requiredCompanyLevel) ? [`content.vehicles[${index}].requiredCompanyLevel`] : [],
      ),
      ...GAME_CONTENT.upgrades.flatMap((upgrade, upgradeIndex) =>
        upgrade.levels.flatMap((level, index) =>
          beyondLevel2(level.requiredCompanyLevel)
            ? [`content.upgrades[${upgradeIndex}].levels[${index}].requiredCompanyLevel`]
            : [],
        ),
      ),
      ...GAME_CONTENT.drivers.flatMap((driver, index) =>
        beyondLevel2(driver.requiredCompanyLevel) ? [`content.drivers[${index}].requiredCompanyLevel`] : [],
      ),
      ...GAME_CONTENT.facilities.flatMap((facility, facilityIndex) =>
        facility.levels.flatMap((level, index) =>
          beyondLevel2(level.requiredCompanyLevel)
            ? [`content.facilities[${facilityIndex}].levels[${index}].requiredCompanyLevel`]
            : [],
        ),
      ),
    ]);
    expect(validateGameConfig(config, catalog).length).toBeGreaterThan(10);
  });

  it('checks the fleet: a garage for every company level that never shrinks, and sound paces, pay, wear and time away', () => {
    const fleet = DEFAULT_GAME_CONFIG.fleet;
    const paths = (changes: Partial<GameConfig['fleet']>): string[] =>
      validateGameConfig({ ...DEFAULT_GAME_CONFIG, fleet: { ...fleet, ...changes } }, catalog).map((issue) => issue.path);

    expect(paths({})).toEqual([]);
    expect(paths({ garageSlots: [2, 3, 4] })).toEqual(['fleet.garageSlots']);
    expect(paths({ garageSlots: [2, 3, 2, 6, 8] })).toEqual(['fleet.garageSlots']);
    expect(paths({ garageSlots: [0, 3, 4, 6, 8] })).toEqual(['fleet.garageSlots']);
    expect(
      paths({ averageSpeedKmh: 0, handlingSeconds: -1, payFactor: 3, incidentDamage: 1.5, repairAtDamage: 0, repairSeconds: 0, awayHours: 48 }),
    ).toEqual([
      'fleet.averageSpeedKmh',
      'fleet.handlingSeconds',
      'fleet.payFactor',
      'fleet.incidentDamage',
      'fleet.repairAtDamage',
      'fleet.repairSeconds',
      'fleet.awayHours',
    ]);
  });

  it('checks the rivals: standing, leads and bonuses, their pay, campaigns, tenders and buy-outs in range', () => {
    const rivals = DEFAULT_GAME_CONFIG.rivals;
    const paths = (changes: Partial<GameConfig['rivals']>): string[] =>
      validateGameConfig({ ...DEFAULT_GAME_CONFIG, rivals: { ...rivals, ...changes } }, catalog).map((issue) => issue.path);

    expect(paths({})).toEqual([]);
    expect(paths({ startingHomePoints: 0, firstTenderSeconds: 0, campaignCost: 0, leaderBonus: 0, tenderPrize: 0 })).toEqual([]);
    expect(
      paths({
        deliveryPoints: 0,
        fleetJobPoints: -1,
        pointsHalfLifeSeconds: 0,
        campaignPoints: Number.NaN,
        campaignCooldownSeconds: 0,
        decisionSeconds: -5,
        tenderEverySeconds: 0,
        tenderPoints: 0,
        tenderRivalSpeedKmh: 0,
      }),
    ).toEqual([
      'rivals.deliveryPoints',
      'rivals.fleetJobPoints',
      'rivals.pointsHalfLifeSeconds',
      'rivals.campaignPoints',
      'rivals.campaignCooldownSeconds',
      'rivals.decisionSeconds',
      'rivals.tenderEverySeconds',
      'rivals.tenderPoints',
      'rivals.tenderRivalSpeedKmh',
    ]);
    expect(
      paths({
        startingHomePoints: -1,
        leadShare: 0,
        leaderBonus: 1.5,
        payFactor: 0,
        driverPayShare: 1,
        campaignCost: 10.5,
        reserveCredits: -1,
        firstTenderSeconds: -1,
        tenderPrize: 2,
        acquisitionPremium: 0.9,
      }),
    ).toEqual([
      'rivals.startingHomePoints',
      'rivals.leadShare',
      'rivals.leaderBonus',
      'rivals.payFactor',
      'rivals.driverPayShare',
      'rivals.campaignCost',
      'rivals.reserveCredits',
      'rivals.firstTenderSeconds',
      'rivals.tenderPrize',
      'rivals.acquisitionPremium',
    ]);
  });

  it('checks the traffic: how many vehicles, how far round the truck, and a speed limit for every kind of road', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      traffic: {
        maxVehicles: 2.5,
        radiusMeters: 100,
        minSpawnDistanceMeters: 150,
        speedLimitsKmh: { street: 45, ringRoad: 0, highway: 90 } as GameConfig['traffic']['speedLimitsKmh'],
      },
    };

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'traffic.maxVehicles',
      'traffic.radiusMeters',
      'traffic.speedLimitsKmh.ringRoad',
      'traffic.speedLimitsKmh.rural',
      'traffic.speedLimitsKmh.lane',
    ]);
    expect(
      validateGameConfig({ ...DEFAULT_GAME_CONFIG, traffic: { ...DEFAULT_GAME_CONFIG.traffic, maxVehicles: 0 } }, catalog),
    ).toEqual([]);
  });

  it('throws crash debris within reason, lets it lie a while, and keeps a few of it', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      crashes: { enabled: 1 as unknown as boolean, throwFactor: 5, restoreAfterSeconds: 0, maxDebris: 2.5 },
    };

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'crashes.enabled',
      'crashes.throwFactor',
      'crashes.restoreAfterSeconds',
      'crashes.maxDebris',
    ]);
    expect(validateGameConfig({ ...DEFAULT_GAME_CONFIG, crashes: { ...DEFAULT_GAME_CONFIG.crashes, enabled: false } }, catalog)).toEqual([]);
  });

  it('keeps the arrival-time pace a share of the speed limit', () => {
    for (const etaPaceFactor of [0, 1.2, Number.NaN]) {
      const config: GameConfig = { ...DEFAULT_GAME_CONFIG, navigation: { etaPaceFactor } };
      expect(validateGameConfig(config, catalog).map((issue) => issue.path), String(etaPaceFactor)).toEqual([
        'navigation.etaPaceFactor',
      ]);
    }
  });

  it('starts in weather that exists, and turns it over a positive time', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      weather: {
        initialWeatherId: 'hurricane',
        clearWeatherId: 'fog',
        changes: 'yes' as unknown as boolean,
        transitionSeconds: 0,
      },
    };

    expect(validateGameConfig(config, catalog)).toEqual([
      { path: 'weather.initialWeatherId', message: 'unknown weather "hurricane"' },
      { path: 'weather.clearWeatherId', message: 'unknown weather "fog"' },
      { path: 'weather.changes', message: expect.any(String) },
      { path: 'weather.transitionSeconds', message: expect.any(String) },
    ]);
  });

  it('ships the high graphics preset by default, and a valid config for every preset', () => {
    expect(applyQualityPreset(DEFAULT_GAME_CONFIG, 'high')).toEqual(DEFAULT_GAME_CONFIG);
    for (const level of QUALITY_LEVELS) {
      expect(validateGameConfig(applyQualityPreset(DEFAULT_GAME_CONFIG, level), catalog), level).toEqual([]);
    }
  });

  it('keeps the picture as sharp on every preset, and the weakest GPUs at one pixel per CSS pixel or more', () => {
    const [low, medium, high] = QUALITY_LEVELS.map((level) => QUALITY_PRESETS[level]);
    expect(low!.maxPixelRatio).toBe(high!.maxPixelRatio);
    expect(medium!.maxPixelRatio).toBe(high!.maxPixelRatio);

    const entry = applyQualityPreset(DEFAULT_GAME_CONFIG, 'low', true).rendering;
    expect(entry.maxPixelRatio).toBeLessThan(low!.maxPixelRatio);
    expect(entry.maxPixelRatio * entry.minResolutionScale).toBeGreaterThanOrEqual(1);
    expect(validateGameConfig(applyQualityPreset(DEFAULT_GAME_CONFIG, 'low', true), catalog)).toEqual([]);
  });

  it('lets every preset draw sharper than its own while frames have time to spare, the weakest GPUs too', () => {
    for (const level of QUALITY_LEVELS) {
      const preset = QUALITY_PRESETS[level];
      expect(preset.sharpestPixelRatio, level).toBeGreaterThan(preset.maxPixelRatio);
    }
    const entry = applyQualityPreset(DEFAULT_GAME_CONFIG, 'high', true).rendering;
    expect(entry.sharpestPixelRatio).toBeGreaterThan(entry.maxPixelRatio);
    // A weak GPU on the high preset: FXAA rather than multisampling, a smaller shadow map, the rest as chosen.
    const weak = applyQualityPreset(DEFAULT_GAME_CONFIG, 'high', false, true).rendering;
    expect(weak).toMatchObject({ msaaSamples: 0, shadowMapSize: 1024, postProcessing: true, bloom: true, vegetationDensity: 1 });
    const broken = { ...DEFAULT_GAME_CONFIG, rendering: { ...DEFAULT_GAME_CONFIG.rendering, sharpestPixelRatio: 1 } };
    expect(validateGameConfig(broken, catalog).map((issue) => issue.path)).toContain('rendering.sharpestPixelRatio');
  });

  it('asks less of weaker devices: less rain, smoke and traffic, no glows or colour pass on low', () => {
    const [low, medium, high] = QUALITY_LEVELS.map((level) => QUALITY_PRESETS[level]);

    expect(low!.trafficVehicles).toBeLessThan(high!.trafficVehicles);
    expect(low!.rainDensity).toBeLessThan(high!.rainDensity);
    expect(low!.particleDensity).toBeLessThan(medium!.particleDensity);
    expect(medium!.particleDensity).toBeLessThan(high!.particleDensity);
    expect(low!.vegetationDensity).toBeLessThan(medium!.vegetationDensity);
    expect(medium!.vegetationDensity).toBeLessThan(high!.vegetationDensity);
    expect(low!.lampGlows).toBe(false);
    // Low draws straight to the screen; medium grades, blooms and smooths the picture in one colour pass; high
    // multisamples the scene for smoother edges.
    expect(low).toMatchObject({ postProcessing: false, bloom: false, antialias: true });
    expect(medium).toMatchObject({ postProcessing: true, bloom: true, msaaSamples: 0, antialias: false });
    expect(high).toMatchObject({ postProcessing: true, bloom: true, msaaSamples: 4, antialias: false });
    // The dynamic resolution never takes a preset under one pixel per CSS pixel: fewer pixels show as blocks.
    for (const preset of [low!, medium!, high!]) {
      expect(preset.maxPixelRatio * preset.minResolutionScale).toBeGreaterThanOrEqual(1);
    }
    // Real-time shadows are for the high preset only (CLAUDE.md: none by default on phones).
    expect([low!.shadowMapSize, medium!.shadowMapSize]).toEqual([0, 0]);
    expect(high!.shadowMapSize).toBeGreaterThanOrEqual(1024);
    const applied = applyQualityPreset(DEFAULT_GAME_CONFIG, 'low');
    expect(applied.rendering).toMatchObject({ quality: 'low', maxPixelRatio: low!.maxPixelRatio, lampGlows: false });
    expect(applied.traffic.maxVehicles).toBe(low!.trafficVehicles);
  });

  it('checks the graphics values', () => {
    const config: GameConfig = {
      ...DEFAULT_GAME_CONFIG,
      rendering: {
        ...DEFAULT_GAME_CONFIG.rendering,
        quality: 'ultra' as never,
        minResolutionScale: 0,
        rainDensity: 1.5,
        particleDensity: -0.5,
        vegetationDensity: 2,
        lampGlows: 'yes' as never,
        postProcessing: 1 as never,
        bloom: undefined as never,
        msaaSamples: 2.5,
        shadowMapSize: 1000,
      },
    };

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'rendering.quality',
      'rendering.minResolutionScale',
      'rendering.rainDensity',
      'rendering.particleDensity',
      'rendering.vegetationDensity',
      'rendering.lampGlows',
      'rendering.postProcessing',
      'rendering.bloom',
      'rendering.msaaSamples',
      'rendering.shadowMapSize',
    ]);
  });

  it('checks the daily reward', () => {
    const paths = (config: GameConfig): string[] => validateGameConfig(config, catalog).map((issue) => issue.path);
    expect(paths({ ...DEFAULT_GAME_CONFIG, dailyReward: { credits: [], levelBonus: 0.5, bonusLevels: 4 } })).toEqual(['dailyReward.credits']);
    expect(paths({ ...DEFAULT_GAME_CONFIG, dailyReward: { credits: [100, 0], levelBonus: 2, bonusLevels: 4 } })).toEqual([
      'dailyReward.credits[1]',
      'dailyReward.levelBonus',
    ]);
  });

  it('requires the frame clamp to allow at least one fixed step', () => {
    const config = withChanges({ simulation: { fixedStepSeconds: 0.05, maxFrameDeltaSeconds: 0.01 } });

    expect(validateGameConfig(config, catalog).map((issue) => issue.path)).toEqual([
      'simulation.maxFrameDeltaSeconds',
    ]);
  });
});
