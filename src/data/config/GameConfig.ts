import { CITY_INCIDENT_KINDS, type CityIncidentKind } from '../definitions/CityIncident';
import { isLogLevel, type LogLevel } from '../../core/logging/Logger';
import { frozenCopy } from '../../core/objects/frozenCopy';
import { MINUTES_PER_DAY } from '../../core/time/dayTime';
import { Validator, type ValidationIssue } from '../../core/validation/Validator';
import type { ContentCatalog } from '../ContentCatalog';
import { ROAD_KINDS, type RoadKind } from '../definitions/MapDefinition';
import { BOOSTER_KINDS, type BoosterKind } from '../definitions/BoosterKind';
import { CRATE_TIERS, isCrateTier, type CrateTier } from '../definitions/CrateTier';
import { PAINT_RARITIES, type PaintRarity } from '../definitions/PaintDefinition';
import { RIVAL_PERSONALITIES, type RivalPersonality } from '../definitions/RivalCompanyDefinition';
import { SEASONS, type Season } from '../definitions/Season';
import type { Credits, Fraction } from '../units';

/**
 * Central tuning values (spec §17: prices and limits live in config, not in
 * world objects). Game code receives the config through the composition root.
 */
export interface GameConfig {
  readonly simulation: {
    /** Duration of one fixed simulation step. */
    readonly fixedStepSeconds: number;
    /** Cap on catch-up steps per frame on slow devices. */
    readonly maxStepsPerFrame: number;
    /** Longer frames are clamped to this (tab switches, hitches). */
    readonly maxFrameDeltaSeconds: number;
  };
  readonly rendering: {
    /** The graphics preset these values come from (applyQualityPreset). */
    readonly quality: QualityLevel;
    /**
     * Upper bound for the device pixel ratio. Phones report 2.5 to 4, and
     * rendering at that resolution costs more fill rate than low/mid devices have.
     */
    readonly maxPixelRatio: number;
    /**
     * The most pixels a CSS pixel gets when frames have time to spare: the
     * dynamic resolution keeps maxPixelRatio (the preset's sharpness) while
     * frames keep up, draws sharper up to this while they are quick, and
     * gives that extra up first (AdaptiveResolution, sharp first).
     */
    readonly sharpestPixelRatio: number;
    readonly antialias: boolean;
    /**
     * The adaptive resolution lowers the pixel ratio to no less than this share of maxPixelRatio, and never under
     * one pixel per CSS pixel (RenderHost): the presets' shares stop there.
     */
    readonly minResolutionScale: Fraction;
    /** Share of the rain's streaks drawn. */
    readonly rainDensity: Fraction;
    /** Share of the exhaust, dust and spray puffs the truck throws. */
    readonly particleDensity: Fraction;
    /** Share of the grass, flowers and bushes on the verges, and how far away they are drawn. */
    readonly vegetationDensity: Fraction;
    /** Glows round lit lamps at night. */
    readonly lampGlows: boolean;
    /**
     * The renderer's last steps (PostProcessing): the scene drawn with its
     * lights past white, then graded by the weather, with darker corners and
     * smooth edges. Off: the scene goes straight to the screen.
     */
    readonly postProcessing: boolean;
    /** With postProcessing: bright lights (lamps, the low sun) bloom into a soft glow. */
    readonly bloom: boolean;
    /** With postProcessing: multisampling of the scene (4: smooth edges); 0 smooths them in the colour pass (FXAA). */
    readonly msaaSamples: number;
    /**
     * The sun's real-time shadows of the truck and the traffic, round the
     * truck: the shadow map's size in texels (a power of two), or 0 for
     * none (the soft shadows under them stay either way).
     */
    readonly shadowMapSize: number;
  };
  readonly missions: {
    /** Seconds the truck must stand still in a bay to load or unload (spec §12). */
    readonly loadingSeconds: number;
    /**
     * Contracts of the day (spec §28–29): how many the generator adds to the
     * job board, and every how many hours a new batch replaces them.
     */
    readonly dailyContracts: { readonly count: number; readonly refreshHours: number };
  };
  readonly economy: {
    /** Price of a litre of diesel at a depot pump (spec §17: prices live in config, not in the world). */
    readonly fuelPricePerLiter: Credits;
    /** Fuel brought to a truck stranded on the road costs this many times the pump price. */
    readonly roadsideFuelPriceFactor: number;
    /** Repairing a truck from 100% damage costs this share of its price; less damage costs proportionally less. */
    readonly fullRepairShare: Fraction;
  };
  readonly fuel: {
    /**
     * The region is a miniature of real roads (spec §76's 35 km prototype in
     * about 11 km): fuel burns as if every map meter were this many. Spec §17
     * still sets the relative consumption. A full tank lasts eight or nine
     * contracts.
     */
    readonly consumptionScale: number;
    /** The HUD warns below this share of a full tank. */
    readonly lowFuelFraction: Fraction;
  };
  readonly traffic: {
    /** NPC vehicles alive at once, all around the truck (0 turns traffic off). */
    readonly maxVehicles: number;
    /** Traffic lives within this distance of the truck; vehicles further away are recycled. */
    readonly radiusMeters: number;
    /** New vehicles appear at least this far from the truck, out of sight. */
    readonly minSpawnDistanceMeters: number;
    /** Speed limits by kind of road, km/h. Each vehicle cruises at its own share of the limit. */
    readonly speedLimitsKmh: Readonly<Record<RoadKind, number>>;
  };
  /**
   * Crashes (CrashService): lamps, bins, benches, bus shelters, speed signs
   * and hay bales the truck drives into hard enough go flying instead of
   * stopping it, and so do the cars and minibuses it wrecks; they tumble
   * about, and what was knocked over stands again once out of sight.
   */
  readonly crashes: {
    /** False: everything the truck hits stops it, as solid as a wall (tests). */
    readonly enabled: boolean;
    /** How hard what gives way is thrown: 1 as the knock's physics has it, more is funnier. */
    readonly throwFactor: number;
    /** What was knocked over and the wrecks lie about at least this long, seconds, and until out of sight. */
    readonly restoreAfterSeconds: number;
    /** How many knocked-over things and wrecks there are at once, at most: the oldest make way. */
    readonly maxDebris: number;
  };
  readonly navigation: {
    /**
     * The arrival time (ETA) assumes the truck drives at this share of each
     * road's speed limit (or of its own top speed, if lower): a truck slows
     * for bends, junctions and traffic.
     */
    readonly etaPaceFactor: Fraction;
  };
  readonly weather: {
    /** WeatherDefinition id the game starts with. */
    readonly initialWeatherId: string;
    /** The weather whose look is a clear day's: the time of day's looks are drawn under it, the others laid over them. */
    readonly clearWeatherId: string;
    /** False keeps the initial weather for good (tests, screenshots). */
    readonly changes: boolean;
    /** One weather turns into the next over this long, seconds. */
    readonly transitionSeconds: number;
  };
  /**
   * The time of day (TimeOfDayService): the game's clock, and the sun and
   * the moon on their real paths over the region for the calendar's date.
   */
  readonly timeOfDay: {
    /** The region's latitude, degrees north: how high the sun climbs and how long the days are, through the year. */
    readonly latitudeDegrees: number;
    /** The clock time (hours) when the sun stands highest: after 12 where the time zone runs ahead of the sun. */
    readonly solarNoonHours: number;
    /** While the clock runs, this many seconds of the day pass each second: the day goes round in 72 minutes at 20. */
    readonly gameSecondsPerSecond: number;
    /** The clock's time (minutes after midnight) in a new game, until the player picks another in Settings. */
    readonly startMinutes: number;
    /** Above this elevation, degrees, the sun lights a full day: the sky is the weather's own. */
    readonly dayFromDegrees: number;
  };
  readonly company: {
    /**
     * XP at which each company level starts, level 1 first (spec §14: five levels in the first version, which the
     * content's level requirements stay within; the ones above are for the long run, and their rewards).
     */
    readonly levelXp: readonly number[];
    /** What each level from the second brings when the player collects it (LevelRewardService), level 2 first. */
    readonly levelRewards: readonly LevelRewardConfig[];
    /** The warehouse's rent piles up for at most this many hours before the player collects it (RentService). */
    readonly rentCapHours: number;
  };
  /** The fleet (spec §27): the company's other trucks, on contracts of their own with hired drivers. */
  readonly fleet: {
    /** How many trucks the company may own at each company level, level 1 first: the garage's size. */
    readonly garageSlots: readonly number[];
    /** A fleet truck's average pace on the region's roads, km/h, before its driver's speed factor. */
    readonly averageSpeedKmh: number;
    /** Loading at one depot and unloading at the next, seconds of each fleet contract. */
    readonly handlingSeconds: number;
    /** A fleet contract pays this share of what the same contract of the day would pay. */
    readonly payFactor: number;
    /** An incident on a contract (a scrape, a kerb) adds this much damage to the truck. */
    readonly incidentDamage: Fraction;
    /** A truck this damaged goes to the workshop before its next contract, and the company pays the repair. */
    readonly repairAtDamage: Fraction;
    /** The workshop keeps it this long, seconds. */
    readonly repairSeconds: number;
    /** While the game was closed, the fleet (and the rivals) go on working for at most this many hours. */
    readonly awayHours: number;
  };
  /**
   * The rival companies (RivalService): standing in the cities and who
   * leads them, campaigns, tenders, and buying a rival out.
   */
  readonly rivals: {
    /** Standing a contract the player drives wins the company in the city it leaves and in the one it reaches. */
    readonly deliveryPoints: number;
    /** Standing a contract a fleet truck delivers (the company's or a rival's) wins in both its cities. */
    readonly fleetJobPoints: number;
    /** Standing halves over this many seconds of play: what was delivered lately counts most. */
    readonly pointsHalfLifeSeconds: number;
    /** A rival's standing in its home city at the start. */
    readonly startingHomePoints: number;
    /** A city's leader has the most standing there, and at least this share of it. */
    readonly leadShare: Fraction;
    /** Contracts from a city the company leads pay this share more (and a rival's, likewise). */
    readonly leaderBonus: Fraction;
    /** A rival's contracts pay this share of what the same contract of the day would (as the fleet's). */
    readonly payFactor: number;
    /** A rival's drivers keep this share of each contract's pay. */
    readonly driverPayShare: Fraction;
    /** A campaign in a city costs this… */
    readonly campaignCost: Credits;
    /** …wins this much standing there… */
    readonly campaignPoints: number;
    /** …and the same company can run the next one there after this many seconds. */
    readonly campaignCooldownSeconds: number;
    /** A rival thinks over buying a truck or running a campaign this often, seconds. */
    readonly decisionSeconds: number;
    /** A rival keeps this much money back when it buys a truck or runs a campaign. */
    readonly reserveCredits: Credits;
    /** The first tender comes to the job board this long after the start, seconds… */
    readonly firstTenderSeconds: number;
    /** …and each one stays there this long, until the next replaces it. */
    readonly tenderEverySeconds: number;
    /** Winning a tender pays this share of its pay on top. */
    readonly tenderPrize: Fraction;
    /** A tender wins its winner this much standing in both its cities. */
    readonly tenderPoints: number;
    /** The rival in a tender drives at this average pace, km/h, times its speed factor. */
    readonly tenderRivalSpeedKmh: number;
    /** Buying a rival out costs its value times this. */
    readonly acquisitionPremium: number;
  };
  readonly newGame: {
    readonly startingCredits: Credits;
    /** VehicleDefinition id of the truck every new company starts with. */
    readonly startingVehicleId: string;
    /** MapDefinition id the driving starts on. */
    readonly startingMapId: string;
  };
  /**
   * Ads and their rewards (spec §35): never forced on the player, never in the drive. A rewarded ad is the player's
   * choice, for a small bonus; an interstitial comes only between contracts, and seldom. MonetizationService owns them.
   */
  readonly monetization: {
    /** A rewarded ad after a delivery pays this share of its total on top… */
    readonly deliveryBonusShare: Fraction;
    /** …at least this much, and at most this much. */
    readonly deliveryBonusMinCredits: Credits;
    readonly deliveryBonusMaxCredits: Credits;
    /** A rewarded ad takes this share off a repair or a fill-up in a depot's yard or at a rest area… */
    readonly serviceDiscount: Fraction;
    /** …this many times a day. */
    readonly serviceDiscountsPerDay: number;
    /** No interstitial before this many deliveries on the device (counted across visits)… */
    readonly interstitialFirstAfterDeliveries: number;
    /** …then one after every this many deliveries… */
    readonly interstitialEveryDeliveries: number;
    /** …and never two closer than this, seconds (a rewarded ad counts too). */
    readonly interstitialMinSeconds: number;
    /** A rewarded ad from the main menu adds this share to every delivery's pay… */
    readonly earningsBoostShare: Fraction;
    /** …for this many minutes of the clock (the game open or not). */
    readonly earningsBoostMinutes: number;
    /** A rewarded ad brings a crate of this tier (the crates' screen), at most this many a day. */
    readonly adCrate: CrateTier;
    readonly adCratesPerDay: number;
  };
  /** The daily reward (DailyRewardService): credits for the first drive of each day, more for each day in a row. */
  readonly dailyReward: {
    /** What each day of the streak pays at company level 1, the first day first; after the last, the streak starts over. */
    readonly credits: readonly Credits[];
    /** Each company level above the first adds this share of it… */
    readonly levelBonus: Fraction;
    /** …up to this many levels above the first. */
    readonly bonusLevels: number;
  };
  /**
   * Crates (CrateService): earned, never sold, and opened for credits and, at times, one of the colours only crates
   * hold (PaintDefinition.crate). Cosmetic: nothing in them makes the game go faster.
   */
  readonly crates: {
    readonly tiers: Readonly<Record<CrateTier, CrateTierConfig>>;
    /**
     * A streak of perfect deliveries (three stars: on time, the cargo flawless) earns a crate on every `bronzeEvery`th
     * of them in a row, a silver one on every `silverEvery`th and a gold one on every `goldEvery`th instead.
     */
    readonly perfectStreak: { readonly bronzeEvery: number; readonly silverEvery: number; readonly goldEvery: number };
    /** Each day's daily reward brings this crate too… */
    readonly dailyCrate: CrateTier;
    /** …and its last day this one instead. */
    readonly dailyStreakCrate: CrateTier;
    /** A free crate waits on the crates' screen every this many hours, collected or not (one at a time)… */
    readonly freeCrateHours: number;
    /** …its tier drawn by these weights. */
    readonly freeCrateWeights: Readonly<Record<CrateTier, number>>;
    /** Collecting every one of the day's quests brings this crate too (QuestService). */
    readonly questBonusCrate: CrateTier;
    /** One upgrade part takes this much off an upgrade level's price (UpgradeService). */
    readonly partCredits: Credits;
    /** The boosters crates hold (SupplyService): what each does, and how often each comes against the others. */
    readonly boosters: {
      /** pay_boost: this share more on each of the next so many deliveries… */
      readonly payShare: Fraction;
      readonly payDeliveries: number;
      /** …xp_boost: twice the experience on each of the next so many. */
      readonly xpDeliveries: number;
      readonly weights: Readonly<Record<BoosterKind, number>>;
    };
  };
  /**
   * Road dirt (RoadDirtService): driving dirties the truck, faster on a wet road, in the snow and off the road;
   * the truck wash cleans it. Its look only.
   */
  readonly roadDirt: {
    /** Kilometres from clean to caked on a dry road. */
    readonly dryKilometers: number;
    /** How many times faster on a soaked road (its spray), in proportion to how wet it is… */
    readonly wetFactor: number;
    /** …in falling snow's slush… */
    readonly snowFactor: number;
    /** …and off the road. */
    readonly offRoadFactor: number;
  };
  /** The sky's wonders (SkyWonderService): the northern lights some nights, and what counts as seeing them. */
  readonly skyWonders: {
    /** The share of the nights with the northern lights, by season (they also need a clear, dark sky). */
    readonly auroraChance: Readonly<Record<Season, Fraction>>;
    /** A shooting star counts as a sighting at most once in this many seconds of play (they fall often at night). */
    readonly meteorCountSeconds: number;
    /**
     * The eclipses (domain/sky/eclipses): on the calendar's days of the new and the full moons, some of them,
     * at an hour of the game's clock; their phases short, so one is seen through in a few minutes.
     */
    readonly eclipses: {
      /** The share of the new moons with an eclipse of the sun on their day… */
      readonly solarChance: Fraction;
      /** …and of the full moons with one of the moon. */
      readonly lunarChance: Fraction;
      /** Game minutes from the moon's first touch of the sun to totality, and from its end to the last touch. */
      readonly solarPartialMinutes: number;
      /** Game minutes of the sun's totality. */
      readonly solarTotalMinutes: number;
      /** Game minutes of the earth's half shadow dimming the moon before its full shadow touches it, and after. */
      readonly lunarPenumbralMinutes: number;
      /** Game minutes from the full shadow's first touch to totality, and from its end to its last. */
      readonly lunarPartialMinutes: number;
      /** Game minutes of the moon's totality. */
      readonly lunarTotalMinutes: number;
    };
  };
  /**
   * The region's rare happenings (CityIncidentService): one at a time, near the truck while it drives, a few
   * minutes apart. Fireworks only after dark.
   */
  readonly cityLife: {
    /** Seconds of driving before the first… */
    readonly firstAfterSeconds: number;
    /** …and between one ending and the next, from–to. */
    readonly gapSeconds: readonly [number, number];
    /** How likely each kind is when one comes, against each other. */
    readonly weights: Readonly<Record<CityIncidentKind, number>>;
    /** How long each lasts, seconds (a chase also ends where its road does). */
    readonly durationSeconds: Readonly<Record<CityIncidentKind, number>>;
    /** It happens at least this far from the truck… */
    readonly nearMeters: number;
    /** …and at most this far. */
    readonly farMeters: number;
    /** How fast the chase goes, m/s. */
    readonly chaseSpeed: number;
  };
  /** The Road Pass (RoadPassService): seasons of tiers climbed by deliveries and quests. */
  readonly roadPass: {
    /** The first season starts on this day of the player's calendar (days since 1970), each lasts this many days. */
    readonly firstSeasonDay: number;
    readonly seasonDays: number;
    /** Points for each tier. */
    readonly pointsPerTier: number;
    /** A delivery earns a point per this many credits of its pay, at least this many; a quest done, this many. */
    readonly creditsPerPoint: Credits;
    readonly leastDeliveryPoints: number;
    readonly questPoints: number;
    /** Each tier's free reward, the first first: as many tiers as rewards. */
    readonly freeRewards: readonly PassReward[];
    /** The tiers (1 the first) where Road Pass Plus gives one of the season's colours, in their order. */
    readonly premiumTiers: readonly number[];
  };
  /** The convoys (ConvoyService): three trucks to ride with now and then, paid by the kilometre. */
  readonly convoy: {
    /** The first after this many seconds on the road, then again after a gap from–to. */
    readonly firstAfterSeconds: number;
    readonly gapSeconds: readonly [number, number];
    /** It forms on a road this far ahead, from–to, bound for one this far, meters. */
    readonly aheadMeters: readonly [number, number];
    readonly routeMeters: readonly [number, number];
    /** Its pace, m/s, and the longest it drives, seconds. */
    readonly speed: number;
    readonly mostSeconds: number;
    /** The truck rides with it within this of one of its trucks, meters, faster than this, m/s. */
    readonly rideMeters: number;
    readonly leastSpeed: number;
    /** Riding with it pays this a kilometre, in tens, if at least this far. */
    readonly creditsPerKm: Credits;
    readonly leastRiddenMeters: number;
  };
  /** The hitchhikers (HitchhikerService): someone by the road now and then, given a lift to a town for a fare. */
  readonly hitchhikers: {
    /** The first after this many seconds on the road, then again after a gap from–to (after a ride, or one walked on). */
    readonly firstAfterSeconds: number;
    readonly gapSeconds: readonly [number, number];
    /** They wait by a road this far ahead, from–to, meters; this long, seconds, or until the truck is this far past. */
    readonly aheadMeters: readonly [number, number];
    readonly waitSeconds: number;
    readonly behindMeters: number;
    /** Picked up with the truck stopped (slower than stopSpeed, m/s) within this of them for stopSeconds. */
    readonly pickUpMeters: number;
    readonly stopSpeed: number;
    readonly stopSeconds: number;
    /** They go to a town this far off as the crow flies, from–to, meters, and get out stopped within dropMeters of its depot. */
    readonly tripMeters: readonly [number, number];
    readonly dropMeters: number;
    /** The fare: this, and this much a kilometre; and this much XP. */
    readonly baseFare: Credits;
    readonly farePerKm: Credits;
    readonly xp: number;
  };
  /** The places to visit (PlaceService): finding one, the diner's puzzle of the day and the truck wash's scrub. */
  readonly places: {
    /** The first stop at each place pays this, and this much XP. */
    readonly findCredits: Credits;
    readonly findXp: number;
    /** The day's Yard Jam at a diner pays this and this much XP, once a day… */
    readonly puzzleCredits: Credits;
    readonly puzzleXp: number;
    /** …and takes at least this many moves (the hardest of some tries if none does). */
    readonly puzzleMinMoves: number;
    /** A truck scrubbed this clean (a share of its dirt) within this long, seconds, earns the wash's tip, once a day. */
    readonly washCleanShare: Fraction;
    readonly washSeconds: number;
    readonly washCredits: Credits;
    /** Street races at the race clubs a company may run a day. */
    readonly racesPerDay: number;
  };
  /** The race clubs' street races (RaceService). */
  readonly races: {
    /** The lights count down this long before the start, seconds. */
    readonly countdownSeconds: number;
    /** The rivals, each a share of the club's best: its top speed, cornering and speeding up. */
    readonly rivalSkills: readonly number[];
    /** The club's best on the route: top speed (m/s), the side pull it corners at and how hard it speeds up and brakes (m/s²). */
    readonly pace: { readonly topSpeed: number; readonly corner: number; readonly accelerate: number; readonly brake: number };
    /** The crates for the podium, first place first. */
    readonly podiumCrates: readonly CrateTier[];
  };
  /** The coach stations' coach lines (CoachLineService): the owner's bus job. */
  readonly coachLines: {
    /** Stops on a line: the station's own, then one in each town, the nearest town first. */
    readonly stops: number;
    /** A town's bus stop serves its line when it stands within this of the town's depot, meters. */
    readonly townReachMeters: number;
    /** A line is no longer than this by road: fewer towns rather than a run too long, meters. */
    readonly longestMeters: number;
    readonly seats: number;
    /** People waiting at a stop, from–to: more in the rush hours, fewer at night. */
    readonly waiting: readonly [number, number];
    /** The share of the people on board who get off at a town's stop (all of them at the last). */
    readonly alightShare: number;
    /** A fare, credits a person, paid as they get off. */
    readonly fareCredits: Credits;
    /** The coach is at a stop within this of it, meters, going no faster than stopSpeed (m/s). */
    readonly stopRadiusMeters: number;
    readonly stopSpeed: number;
    /** At a stop the doors take this long, seconds, and every person getting off or on this long more. */
    readonly doorSeconds: number;
    readonly secondsPerPerson: number;
    /** The timetable drives each road at this share of its speed limit. */
    readonly timetablePace: number;
    /** No later than this at a stop is on time, seconds. */
    readonly lateGraceSeconds: number;
    /** Comfort (100 at the start): a pull along or across the road beyond gentlePull (m/s²) costs comfortPerPull points per m/s² over it a second, a knock comfortPerKnock. */
    readonly gentlePull: number;
    readonly comfortPerPull: number;
    readonly comfortPerKnock: number;
    /** On top of the fares: this share of them for a run on time at every stop… */
    readonly onTimeBonusShare: number;
    /** …and up to this share for comfort (all of it at 100). */
    readonly comfortBonusShare: number;
    /** Experience for each person carried. */
    readonly xpPerPassenger: number;
    /** A station's city line (planCityLine): round its town's bus shelters and back, the rest as the coach line's. */
    readonly city: {
      /** Stops: the station's, the shelters', the station's again. */
      readonly stops: number;
      /** The shelters within this of the station, as the crow flies, meters. */
      readonly reachMeters: number;
      /** About this long at the most, back at the station, meters. */
      readonly longestMeters: number;
      /** A city fare, credits a person. */
      readonly fareCredits: Credits;
    };
    /**
     * The match-day charter (planCharterLine): every evening the stadiums have a match at `kickOffHour` (local,
     * the game's clock), lasting `matchHours`; from `fromHour` until kick-off the coach stations carry a full coach
     * of fans there, at the charter fare.
     */
    readonly charter: {
      readonly fromHour: number;
      readonly kickOffHour: number;
      readonly matchHours: number;
      readonly fareCredits: Credits;
    };
  };
  /** The weekly cup (WeeklyCupService): points for deliveries, the top three paid when the week ends. */
  readonly weeklyCup: {
    /** A delivery of the company's own earns a point per this many credits of its pay, at least this many… */
    readonly creditsPerPoint: Credits;
    readonly leastDeliveryPoints: number;
    /** …and a hired driver's a point per this many credits of its profit. */
    readonly fleetCreditsPerPoint: Credits;
    /** A rival earns this many points a week for each truck it runs, by its manner, its luck that week from–to. */
    readonly rivalPointsPerTruck: number;
    readonly mannerFactors: Readonly<Record<RivalPersonality, number>>;
    readonly rivalLuck: readonly [number, number];
    /** What first, second and third place win: credits and a crate (null for none). */
    readonly rewards: readonly { readonly credits: Credits; readonly crate: CrateTier | null }[];
  };
  /** The used-truck market in the garage (UsedTruckMarket). */
  readonly usedTrucks: {
    /** A new list every this many hours of the clock, of this many trucks. */
    readonly refreshHours: number;
    readonly offers: number;
    /** Cheaper than new by a share from–to, worn from–to, driven from–to km. */
    readonly discount: readonly [Fraction, Fraction];
    readonly damage: readonly [Fraction, Fraction];
    readonly odometerKm: readonly [number, number];
    /** How likely one is in another colour, and with an upgrade fitted. */
    readonly paintChance: Fraction;
    readonly upgradeChance: Fraction;
  };
  /** The road's events (RoadEventService): speed cameras, road works, stranded drivers, the safe-driving bonus. */
  readonly roadEvents: {
    /** A camera checks a truck passing within this of the road beside it, meters. */
    readonly cameraReachMeters: number;
    /** Over the limit by this share and this many km/h more, a truck is caught. */
    readonly toleranceShare: Fraction;
    readonly toleranceKmh: number;
    /** A fine: this, and this for every km/h over the limit, in tens of credits, at most this; doubled at road works. */
    readonly fineBase: Credits;
    readonly finePerKmh: Credits;
    readonly fineMost: Credits;
    /** Running a red light (traffic/trafficSignals.ts): the first time ever a warning, then this fine. */
    readonly redLightFine: Credits;
    /** Road works on the main roads each day, their limit, and how much longer the GPS counts each, meters. */
    readonly workZonesPerDay: number;
    readonly workZoneLimitKmh: number;
    readonly workZoneDetourMeters: number;
    /** A stranded driver after this many seconds on the road, then again after a gap from–to. */
    readonly strandedFirstSeconds: number;
    readonly strandedGapSeconds: readonly [number, number];
    /** Placed this far ahead of the truck, from–to, meters; gone after this long or this far behind. */
    readonly strandedAheadMeters: readonly [number, number];
    readonly strandedSeconds: number;
    readonly strandedBehindMeters: number;
    /** Helping: stopped within this of the car (meters, below this speed in m/s) for this long. */
    readonly helpMeters: number;
    readonly helpSpeed: number;
    readonly helpSeconds: number;
    /** What helping pays: this, and this per company level. */
    readonly helpReward: Credits;
    readonly helpRewardPerLevel: Credits;
    /** A contract delivered without a fine or a knock pays this share of its pay more, in tens. */
    readonly safeDrivingShare: Fraction;
  };
  /** The research tree (ResearchService): the points the company's own deliveries earn toward it. */
  readonly research: {
    /** Research points a delivery earns… */
    readonly pointsPerDelivery: number;
    /** …and more for a perfect one (three stars). */
    readonly perfectBonusPoints: number;
  };
  /** When the game asks the player to rate it on the store (ReviewService): seldom, after deliveries in good order. */
  readonly review: {
    /** Deliveries in good order before the first ask… */
    readonly firstAfterDeliveries: number;
    /** …a delivery in good order arriving with its cargo damaged no more than this… */
    readonly maxCargoDamage: Fraction;
    /** …then never again for this many days… */
    readonly daysBetween: number;
    /** …and never more than this many times. */
    readonly maxAsks: number;
  };
  /**
   * The phone's reminders while the game is away (ReminderService, the Android app's local notifications): at most one
   * a day, only between these local hours, and only once the player allowed them.
   */
  readonly reminders: {
    /** The days after the one the player leaves on that the daily reward is reminded of (1: tomorrow). */
    readonly dailyRewardDays: readonly number[];
    /** No reminder before this local hour… */
    readonly earliestHour: number;
    /** …or after this one. */
    readonly latestHour: number;
    /** The free crate is reminded of the same day only when it is ready at least this many hours after leaving. */
    readonly freeCrateMinHours: number;
  };
  readonly debug: {
    readonly logLevel: LogLevel;
    /** Shows FPS, draw calls and triangles (enable in the browser with `?debug`). */
    readonly showPerfOverlay: boolean;
    /** Auto-drive without its research (`?autodrive=1`, for testing it). */
    readonly unlockAutoDrive: boolean;
  };
}

export { CRATE_TIERS, isCrateTier, type CrateTier } from '../definitions/CrateTier';

/** A reward on the Road Pass's free track: credits, a crate, upgrade parts or a booster. */
export type PassReward =
  | { readonly kind: 'credits'; readonly amount: Credits }
  | { readonly kind: 'crate'; readonly tier: CrateTier }
  | { readonly kind: 'parts'; readonly amount: number }
  | { readonly kind: 'booster'; readonly booster: BoosterKind };

/** What a crate of one tier holds. */
export interface CrateTierConfig {
  /** Credits, drawn evenly between the two. */
  readonly credits: readonly [Credits, Credits];
  /** How often it holds a crate colour the company has not got yet as well. */
  readonly paintChance: Fraction;
  /** Which rarity that colour is, by these weights against each other. */
  readonly rarityWeights: Readonly<Record<PaintRarity, number>>;
  /** How often it holds upgrade parts as well, and how many (evenly between the two). */
  readonly partsChance: Fraction;
  readonly parts: readonly [number, number];
  /** How often it holds a booster as well (its kind by GameConfig.crates.boosters.weights). */
  readonly boosterChance: Fraction;
}

/** What a company level brings when it is collected. */
export interface LevelRewardConfig {
  readonly credits: Credits;
  readonly crate: CrateTier;
}

/** More NPC vehicles than this would cost too much on low-end phones. */
export const MAX_TRAFFIC_VEHICLES = 48;

/** Graphics presets, from weak phones to desktops. */
export const QUALITY_LEVELS = ['low', 'medium', 'high'] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

/** The player's graphics setting: a preset, or `auto` to let the device decide. */
export const QUALITY_CHOICES = ['auto', ...QUALITY_LEVELS] as const;
export type QualityChoice = (typeof QUALITY_CHOICES)[number];

export function isQualityChoice(value: unknown): value is QualityChoice {
  return (QUALITY_CHOICES as readonly unknown[]).includes(value);
}

/** What a graphics preset sets (applyQualityPreset). */
export interface QualityPreset {
  readonly maxPixelRatio: number;
  readonly sharpestPixelRatio: number;
  /** The canvas's own edge smoothing: for the preset without the colour pass, which smooths them otherwise. */
  readonly antialias: boolean;
  readonly minResolutionScale: Fraction;
  readonly rainDensity: Fraction;
  readonly particleDensity: Fraction;
  readonly vegetationDensity: Fraction;
  readonly lampGlows: boolean;
  readonly postProcessing: boolean;
  readonly bloom: boolean;
  readonly msaaSamples: number;
  readonly shadowMapSize: number;
  /** NPC vehicles around the truck. */
  readonly trafficVehicles: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityLevel, QualityPreset>> = frozenCopy({
  // Every preset draws as sharp: a lower one gives up effects, plants and traffic, never the picture's pixels.
  low: {
    maxPixelRatio: 1.5,
    sharpestPixelRatio: 2,
    // No colour pass to smooth the edges: the canvas does, cheaply on phones' tiled GPUs.
    antialias: true,
    minResolutionScale: 0.75,
    rainDensity: 0.5,
    particleDensity: 0.5,
    vegetationDensity: 0.45,
    lampGlows: false,
    postProcessing: false,
    bloom: false,
    msaaSamples: 0,
    shadowMapSize: 0,
    trafficVehicles: 8,
  },
  medium: {
    maxPixelRatio: 1.5,
    sharpestPixelRatio: 2,
    antialias: false,
    minResolutionScale: 0.75,
    rainDensity: 0.75,
    particleDensity: 0.75,
    vegetationDensity: 0.75,
    lampGlows: true,
    postProcessing: true,
    bloom: true,
    msaaSamples: 0,
    shadowMapSize: 0,
    trafficVehicles: 12,
  },
  high: {
    maxPixelRatio: 1.5,
    sharpestPixelRatio: 2,
    antialias: false,
    minResolutionScale: 0.75,
    rainDensity: 1,
    particleDensity: 1,
    vegetationDensity: 1,
    lampGlows: true,
    postProcessing: true,
    bloom: true,
    msaaSamples: 4,
    shadowMapSize: 2048,
    trafficVehicles: 16,
  },
});

/**
 * The weakest phones' GPUs (deviceQuality.isEntryGpu) fill too few pixels for
 * the presets' sharpness: this pixel ratio at most, and this share of it
 * under load (one pixel per CSS pixel, the least any phone draws).
 */
export const ENTRY_GPU_MAX_PIXEL_RATIO = 1.25;
export const ENTRY_GPU_MIN_RESOLUTION_SCALE = 0.8;
/** The most they draw when frames have time to spare (sharpestPixelRatio). */
export const ENTRY_GPU_SHARPEST_PIXEL_RATIO = 1.5;
/**
 * A weak GPU (deviceQuality.isWeakGpu) on a preset with the colour pass or
 * shadows, chosen by the player: its edges smoothed by FXAA rather than
 * multisampling (four samples a pixel through a half-float target is more
 * than it fills), and the sun's shadow map at most this many texels square.
 */
export const WEAK_GPU_SHADOW_MAP_SIZE = 1024;

/**
 * `config` with the graphics preset `level`: rain, smoke and dust, glows,
 * the colour pass and its bloom and smoothing, the sun's shadows, and how
 * much traffic. `entryGpu`: the weakest phones' sharpness; `weakGpu` (an
 * entry GPU is one): no multisampling, a smaller shadow map.
 */
export function applyQualityPreset(config: GameConfig, level: QualityLevel, entryGpu = false, weakGpu = entryGpu): GameConfig {
  const { trafficVehicles, ...chosen } = QUALITY_PRESETS[level];
  const preset = weakGpu
    ? { ...chosen, msaaSamples: 0, shadowMapSize: Math.min(chosen.shadowMapSize, WEAK_GPU_SHADOW_MAP_SIZE) }
    : chosen;
  const rendering = entryGpu
    ? {
        ...preset,
        maxPixelRatio: ENTRY_GPU_MAX_PIXEL_RATIO,
        sharpestPixelRatio: ENTRY_GPU_SHARPEST_PIXEL_RATIO,
        minResolutionScale: ENTRY_GPU_MIN_RESOLUTION_SCALE,
      }
    : preset;
  return {
    ...config,
    rendering: { ...config.rendering, ...rendering, quality: level },
    traffic: { ...config.traffic, maxVehicles: trafficVehicles },
  };
}

export const DEFAULT_GAME_CONFIG: GameConfig = frozenCopy<GameConfig>({
  simulation: {
    fixedStepSeconds: 1 / 60,
    maxStepsPerFrame: 5,
    maxFrameDeltaSeconds: 0.25,
  },
  // The high preset (QUALITY_PRESETS); the browser entry picks the preset for the device.
  rendering: {
    quality: 'high',
    maxPixelRatio: 1.5,
    sharpestPixelRatio: 2,
    antialias: false,
    minResolutionScale: 0.75,
    rainDensity: 1,
    particleDensity: 1,
    vegetationDensity: 1,
    lampGlows: true,
    postProcessing: true,
    bloom: true,
    msaaSamples: 4,
    shadowMapSize: 2048,
  },
  missions: {
    loadingSeconds: 3,
    dailyContracts: { count: 5, refreshHours: 6 },
  },
  economy: {
    fuelPricePerLiter: 12,
    roadsideFuelPriceFactor: 2,
    fullRepairShare: 0.25,
  },
  fuel: {
    consumptionScale: 10,
    lowFuelFraction: 0.15,
  },
  traffic: {
    maxVehicles: 16,
    radiusMeters: 700,
    minSpawnDistanceMeters: 180,
    speedLimitsKmh: { street: 45, ringRoad: 60, highway: 90, rural: 70, lane: 40 },
  },
  crashes: {
    enabled: true,
    throwFactor: 1.3,
    restoreAfterSeconds: 45,
    maxDebris: 24,
  },
  navigation: {
    etaPaceFactor: 0.8,
  },
  weather: {
    initialWeatherId: 'clear',
    clearWeatherId: 'clear',
    changes: true,
    transitionSeconds: 25,
  },
  timeOfDay: {
    // An Aegean coast: the sun highest just before one o'clock (the time zone runs ahead of it).
    latitudeDegrees: 39,
    solarNoonHours: 12.8,
    gameSecondsPerSecond: 20,
    startMinutes: 10 * 60,
    dayFromDegrees: 12,
  },
  company: {
    // Level 2 in about four easy deliveries, the first session's (an early goal keeps a new player); the rest spaced as before.
    levelXp: [0, 400, 3000, 6500, 12000, 20000, 30000, 43000, 60000, 80000],
    levelRewards: [
      { credits: 1500, crate: 'silver' },
      { credits: 2500, crate: 'silver' },
      { credits: 4000, crate: 'silver' },
      { credits: 6000, crate: 'gold' },
      { credits: 8000, crate: 'silver' },
      { credits: 10000, crate: 'gold' },
      { credits: 12000, crate: 'gold' },
      { credits: 15000, crate: 'gold' },
      { credits: 25000, crate: 'gold' },
    ],
    rentCapHours: 8,
  },
  fleet: {
    garageSlots: [2, 3, 4, 6, 8, 8, 9, 9, 10, 10],
    averageSpeedKmh: 45,
    handlingSeconds: 60,
    payFactor: 0.75,
    incidentDamage: 0.2,
    repairAtDamage: 0.5,
    repairSeconds: 120,
    awayHours: 2,
  },
  rivals: {
    deliveryPoints: 20,
    fleetJobPoints: 8,
    pointsHalfLifeSeconds: 1800,
    startingHomePoints: 60,
    leadShare: 0.35,
    leaderBonus: 0.15,
    payFactor: 0.75,
    driverPayShare: 0.25,
    campaignCost: 6000,
    campaignPoints: 40,
    campaignCooldownSeconds: 600,
    decisionSeconds: 60,
    reserveCredits: 3000,
    firstTenderSeconds: 180,
    tenderEverySeconds: 480,
    tenderPrize: 0.6,
    tenderPoints: 30,
    tenderRivalSpeedKmh: 40,
    acquisitionPremium: 1.25,
  },
  newGame: {
    startingCredits: 5000, // Placeholder until the economy step (roadmap step 14).
    startingVehicleId: 'rh_h1',
    startingMapId: 'north_valley',
  },
  monetization: {
    // The rewarded ads pay well enough to be worth a player's half-minute (the owner: more than a quarter).
    deliveryBonusShare: 0.5,
    deliveryBonusMinCredits: 150,
    deliveryBonusMaxCredits: 4000,
    serviceDiscount: 0.5,
    serviceDiscountsPerDay: 5,
    interstitialFirstAfterDeliveries: 2,
    interstitialEveryDeliveries: 2,
    interstitialMinSeconds: 240,
    earningsBoostShare: 0.5,
    earningsBoostMinutes: 60,
    adCrate: 'silver',
    adCratesPerDay: 3,
  },
  dailyReward: {
    credits: [300, 500, 800, 1200, 1600, 2200, 4000],
    levelBonus: 0.5,
    bonusLevels: 4,
  },
  crates: {
    tiers: {
      bronze: {
        credits: [300, 900],
        paintChance: 0.12,
        rarityWeights: { rare: 1, epic: 0.15, legendary: 0.02 },
        partsChance: 0.5,
        parts: [1, 2],
        boosterChance: 0.3,
      },
      silver: {
        credits: [900, 2400],
        paintChance: 0.3,
        rarityWeights: { rare: 1, epic: 0.4, legendary: 0.08 },
        partsChance: 0.75,
        parts: [2, 4],
        boosterChance: 0.5,
      },
      gold: {
        credits: [2500, 6000],
        paintChance: 0.6,
        rarityWeights: { rare: 0.6, epic: 0.6, legendary: 0.3 },
        partsChance: 1,
        parts: [4, 8],
        boosterChance: 0.8,
      },
    },
    perfectStreak: { bronzeEvery: 3, silverEvery: 5, goldEvery: 10 },
    dailyCrate: 'bronze',
    dailyStreakCrate: 'silver',
    freeCrateHours: 6,
    freeCrateWeights: { bronze: 75, silver: 20, gold: 5 },
    questBonusCrate: 'gold',
    partCredits: 500,
    boosters: {
      payShare: 0.25,
      payDeliveries: 3,
      xpDeliveries: 3,
      weights: { pay_boost: 3, xp_boost: 3, free_refuel: 2, free_repair: 2 },
    },
  },
  roadDirt: {
    // Dusty after a long dry run, caked after a rainy evening's work; a field in an hour.
    dryKilometers: 60,
    wetFactor: 3,
    snowFactor: 3.5,
    offRoadFactor: 6,
  },
  skyWonders: {
    auroraChance: { spring: 0.15, summer: 0.08, autumn: 0.25, winter: 0.5 },
    meteorCountSeconds: 300,
    // About one of each a month; at 20 game seconds a second, the sun's lasts under six minutes, the moon's ten.
    eclipses: {
      solarChance: 0.5,
      lunarChance: 0.5,
      solarPartialMinutes: 50,
      solarTotalMinutes: 12,
      lunarPenumbralMinutes: 30,
      lunarPartialMinutes: 50,
      lunarTotalMinutes: 40,
    },
  },
  research: {
    pointsPerDelivery: 1,
    perfectBonusPoints: 1,
  },
  roadPass: {
    // Monday 2 November 2026.
    firstSeasonDay: 20_759,
    seasonDays: 28,
    pointsPerTier: 60,
    creditsPerPoint: 100,
    leastDeliveryPoints: 5,
    questPoints: 20,
    freeRewards: [
      { kind: 'credits', amount: 1_000 },
      { kind: 'parts', amount: 2 },
      { kind: 'crate', tier: 'bronze' },
      { kind: 'booster', booster: 'pay_boost' },
      { kind: 'credits', amount: 2_000 },
      { kind: 'booster', booster: 'free_refuel' },
      { kind: 'crate', tier: 'bronze' },
      { kind: 'parts', amount: 3 },
      { kind: 'credits', amount: 3_000 },
      { kind: 'booster', booster: 'xp_boost' },
      { kind: 'crate', tier: 'silver' },
      { kind: 'booster', booster: 'free_repair' },
      { kind: 'credits', amount: 4_000 },
      { kind: 'parts', amount: 4 },
      { kind: 'crate', tier: 'silver' },
      { kind: 'booster', booster: 'pay_boost' },
      { kind: 'credits', amount: 6_000 },
      { kind: 'parts', amount: 5 },
      { kind: 'booster', booster: 'xp_boost' },
      { kind: 'crate', tier: 'gold' },
    ],
    premiumTiers: [4, 8, 12, 16, 20],
  },
  convoy: {
    firstAfterSeconds: 360,
    gapSeconds: [540, 900],
    aheadMeters: [120, 320],
    routeMeters: [2200, 3800],
    speed: 17,
    mostSeconds: 420,
    rideMeters: 45,
    leastSpeed: 5,
    creditsPerKm: 160,
    leastRiddenMeters: 300,
  },
  // A lift of five kilometres pays about 570: a little for a stop on the way, more than a stranded driver's thanks.
  hitchhikers: {
    firstAfterSeconds: 150,
    gapSeconds: [300, 600],
    aheadMeters: [280, 520],
    waitSeconds: 150,
    behindMeters: 250,
    pickUpMeters: 14,
    stopSpeed: 1,
    stopSeconds: 1.5,
    tripMeters: [2500, 9000],
    dropMeters: 350,
    baseFare: 120,
    farePerKm: 90,
    xp: 30,
  },
  places: {
    findCredits: 500,
    findXp: 60,
    puzzleCredits: 1200,
    puzzleXp: 100,
    puzzleMinMoves: 9,
    washCleanShare: 0.9,
    washSeconds: 30,
    washCredits: 300,
    racesPerDay: 3,
  },
  races: {
    countdownSeconds: 3,
    // The club's best is near what its car can do (RACE_CAR: about 5 m/s² off the line, 0.95 g round bends); its rivals
    // a little under, the quickest close to it, so a clean race through the traffic is needed to win.
    rivalSkills: [0.8, 0.88, 0.96],
    pace: { topSpeed: 50, corner: 8.5, accelerate: 4.6, brake: 7 },
    podiumCrates: ['gold', 'silver', 'bronze'],
  },
  coachLines: {
    stops: 5,
    townReachMeters: 1200,
    // About twelve minutes at the timetable's pace.
    longestMeters: 11_000,
    seats: 40,
    waiting: [3, 11],
    alightShare: 0.4,
    // A run of four towns carries thirty people or so: a little over a long contract's pay for about as long a drive.
    fareCredits: 70,
    stopRadiusMeters: 12,
    stopSpeed: 0.8,
    doorSeconds: 3,
    secondsPerPerson: 0.7,
    timetablePace: 0.85,
    lateGraceSeconds: 60,
    gentlePull: 2.2,
    comfortPerPull: 5,
    comfortPerKnock: 15,
    onTimeBonusShare: 0.25,
    comfortBonusShare: 0.25,
    xpPerPassenger: 4,
    // Four to six minutes round the town: a short job between contracts, paying about as much a minute as the long line.
    city: { stops: 7, reachMeters: 1800, longestMeters: 6000, fareCredits: 25 },
    // Forty fans, a few kilometres: about as much a minute as a city loop, a full coach to keep comfortable.
    charter: { fromHour: 13, kickOffHour: 19, matchHours: 2, fareCredits: 30 },
  },
  weeklyCup: {
    creditsPerPoint: 100,
    leastDeliveryPoints: 5,
    fleetCreditsPerPoint: 200,
    rivalPointsPerTruck: 90,
    mannerFactors: { ruthless: 1.2, flashy: 1.05, steady: 0.95, thrifty: 0.85 },
    rivalLuck: [0.8, 1.2],
    rewards: [
      { credits: 15_000, crate: 'gold' },
      { credits: 8_000, crate: 'silver' },
      { credits: 4_000, crate: 'bronze' },
    ],
  },
  usedTrucks: {
    refreshHours: 6,
    offers: 3,
    discount: [0.25, 0.45],
    damage: [0.08, 0.35],
    odometerKm: [40_000, 420_000],
    paintChance: 0.5,
    upgradeChance: 0.4,
  },
  roadEvents: {
    cameraReachMeters: 14,
    toleranceShare: 0.08,
    toleranceKmh: 2,
    fineBase: 150,
    redLightFine: 400,
    finePerKmh: 20,
    fineMost: 1500,
    workZonesPerDay: 3,
    workZoneLimitKmh: 40,
    workZoneDetourMeters: 1500,
    strandedFirstSeconds: 240,
    strandedGapSeconds: [420, 780],
    strandedAheadMeters: [280, 620],
    strandedSeconds: 300,
    strandedBehindMeters: 450,
    helpMeters: 16,
    helpSpeed: 1.2,
    helpSeconds: 3,
    helpReward: 250,
    helpRewardPerLevel: 50,
    safeDrivingShare: 0.05,
  },
  cityLife: {
    firstAfterSeconds: 120,
    gapSeconds: [300, 540],
    weights: { building_fire: 3, police_chase: 3, fireworks: 2 },
    durationSeconds: { building_fire: 240, police_chase: 150, fireworks: 100 },
    nearMeters: 140,
    farMeters: 520,
    chaseSpeed: 21,
  },
  review: {
    firstAfterDeliveries: 5,
    maxCargoDamage: 0.1,
    daysBetween: 60,
    maxAsks: 3,
  },
  reminders: {
    // Tomorrow, and once more two days on: a player gone three days has most likely left, and is let be after that.
    dailyRewardDays: [1, 3],
    earliestHour: 10,
    latestHour: 21,
    freeCrateMinHours: 2,
  },
  debug: {
    logLevel: 'info',
    showPerfOverlay: false,
    unlockAutoDrive: false,
  },
});

function validateRivals(validator: Validator, rivals: GameConfig['rivals']): void {
  for (const key of [
    'deliveryPoints',
    'fleetJobPoints',
    'pointsHalfLifeSeconds',
    'campaignPoints',
    'campaignCooldownSeconds',
    'decisionSeconds',
    'tenderEverySeconds',
    'tenderPoints',
    'tenderRivalSpeedKmh',
  ] as const) {
    validator.positiveNumber(rivals[key], `rivals.${key}`);
  }
  validator.check(
    Number.isFinite(rivals.startingHomePoints) && rivals.startingHomePoints >= 0,
    'rivals.startingHomePoints',
    'must be 0 or more',
  );
  validator.check(
    Number.isFinite(rivals.leadShare) && rivals.leadShare > 0 && rivals.leadShare <= 1,
    'rivals.leadShare',
    'must be greater than 0 and at most 1',
  );
  validator.fraction(rivals.leaderBonus, 'rivals.leaderBonus');
  validator.check(
    Number.isFinite(rivals.payFactor) && rivals.payFactor > 0 && rivals.payFactor <= 2,
    'rivals.payFactor',
    'must be greater than 0 and at most 2',
  );
  validator.check(
    Number.isFinite(rivals.driverPayShare) && rivals.driverPayShare >= 0 && rivals.driverPayShare < 1,
    'rivals.driverPayShare',
    'must be 0 or more and less than 1',
  );
  validator.nonNegativeInteger(rivals.campaignCost, 'rivals.campaignCost');
  validator.nonNegativeInteger(rivals.reserveCredits, 'rivals.reserveCredits');
  validator.check(
    Number.isFinite(rivals.firstTenderSeconds) && rivals.firstTenderSeconds >= 0,
    'rivals.firstTenderSeconds',
    'must be 0 or more',
  );
  validator.fraction(rivals.tenderPrize, 'rivals.tenderPrize');
  validator.check(
    Number.isFinite(rivals.acquisitionPremium) && rivals.acquisitionPremium >= 1,
    'rivals.acquisitionPremium',
    'must be 1 or more',
  );
}

/** Checks value ranges and that the config only references existing content. */
export function validateGameConfig(config: GameConfig, content: ContentCatalog): readonly ValidationIssue[] {
  const validator = new Validator();
  const {
    simulation,
    rendering,
    missions,
    economy,
    fuel,
    traffic,
    crashes,
    navigation,
    weather,
    timeOfDay,
    company,
    fleet,
    rivals,
    newGame,
    monetization,
    dailyReward,
    crates,
    skyWonders,
    research,
    roadPass,
    convoy,
    hitchhikers,
    places,
    races,
    coachLines,
    weeklyCup,
    usedTrucks,
    roadEvents,
    cityLife,
    review,
    reminders,
    debug,
  } = config;

  validator.check(
    Number.isFinite(simulation.fixedStepSeconds) &&
      simulation.fixedStepSeconds > 0 &&
      simulation.fixedStepSeconds <= 0.1,
    'simulation.fixedStepSeconds',
    'must be greater than 0 and at most 0.1',
  );
  validator.positiveInteger(simulation.maxStepsPerFrame, 'simulation.maxStepsPerFrame');
  validator.check(
    Number.isFinite(simulation.maxFrameDeltaSeconds) && simulation.maxFrameDeltaSeconds >= simulation.fixedStepSeconds,
    'simulation.maxFrameDeltaSeconds',
    'must be at least fixedStepSeconds',
  );
  validator.oneOf(rendering.quality, QUALITY_LEVELS, 'rendering.quality');
  validator.positiveNumber(rendering.maxPixelRatio, 'rendering.maxPixelRatio');
  validator.check(
    rendering.sharpestPixelRatio >= rendering.maxPixelRatio,
    'rendering.sharpestPixelRatio',
    'must be at least maxPixelRatio: the preset\'s own sharpness is never above the sharpest',
  );
  validator.boolean(rendering.antialias, 'rendering.antialias');
  validator.check(
    Number.isFinite(rendering.minResolutionScale) && rendering.minResolutionScale > 0 && rendering.minResolutionScale <= 1,
    'rendering.minResolutionScale',
    'must be greater than 0 and at most 1',
  );
  validator.fraction(rendering.rainDensity, 'rendering.rainDensity');
  validator.fraction(rendering.particleDensity, 'rendering.particleDensity');
  validator.fraction(rendering.vegetationDensity, 'rendering.vegetationDensity');
  validator.boolean(rendering.lampGlows, 'rendering.lampGlows');
  validator.boolean(rendering.postProcessing, 'rendering.postProcessing');
  validator.boolean(rendering.bloom, 'rendering.bloom');
  validator.check(
    Number.isInteger(rendering.msaaSamples) && rendering.msaaSamples >= 0 && rendering.msaaSamples <= 8,
    'rendering.msaaSamples',
    'must be a whole number from 0 to 8',
  );
  validator.check(
    rendering.shadowMapSize === 0 ||
      (Number.isInteger(Math.log2(rendering.shadowMapSize)) && rendering.shadowMapSize >= 256 && rendering.shadowMapSize <= 4096),
    'rendering.shadowMapSize',
    'must be 0 or a power of two from 256 to 4096',
  );
  validator.check(
    Number.isFinite(missions.loadingSeconds) && missions.loadingSeconds > 0 && missions.loadingSeconds <= 30,
    'missions.loadingSeconds',
    'must be greater than 0 and at most 30',
  );
  const daily = missions.dailyContracts;
  validator.check(
    Number.isInteger(daily.count) && daily.count >= 0 && daily.count <= 12,
    'missions.dailyContracts.count',
    'must be a whole number from 0 to 12',
  );
  validator.check(
    Number.isFinite(daily.refreshHours) && daily.refreshHours >= 1,
    'missions.dailyContracts.refreshHours',
    'must be at least 1',
  );
  validator.positiveInteger(economy.fuelPricePerLiter, 'economy.fuelPricePerLiter');
  validator.check(
    Number.isFinite(economy.roadsideFuelPriceFactor) && economy.roadsideFuelPriceFactor >= 1,
    'economy.roadsideFuelPriceFactor',
    'must be at least 1',
  );
  validator.check(economy.fullRepairShare > 0 && economy.fullRepairShare <= 1, 'economy.fullRepairShare', 'must be greater than 0 and at most 1');
  validator.positiveNumber(fuel.consumptionScale, 'fuel.consumptionScale');
  validator.fraction(fuel.lowFuelFraction, 'fuel.lowFuelFraction');
  validator.check(
    Number.isInteger(traffic.maxVehicles) && traffic.maxVehicles >= 0 && traffic.maxVehicles <= MAX_TRAFFIC_VEHICLES,
    'traffic.maxVehicles',
    `must be a whole number from 0 to ${MAX_TRAFFIC_VEHICLES}`,
  );
  validator.positiveNumber(traffic.minSpawnDistanceMeters, 'traffic.minSpawnDistanceMeters');
  validator.check(
    Number.isFinite(traffic.radiusMeters) && traffic.radiusMeters > traffic.minSpawnDistanceMeters,
    'traffic.radiusMeters',
    'must be greater than minSpawnDistanceMeters',
  );
  for (const kind of ROAD_KINDS) {
    validator.positiveNumber(traffic.speedLimitsKmh?.[kind], `traffic.speedLimitsKmh.${kind}`);
  }
  validator.boolean(crashes.enabled, 'crashes.enabled');
  validator.check(
    Number.isFinite(crashes.throwFactor) && crashes.throwFactor > 0 && crashes.throwFactor <= 3,
    'crashes.throwFactor',
    'must be greater than 0 and at most 3',
  );
  validator.positiveNumber(crashes.restoreAfterSeconds, 'crashes.restoreAfterSeconds');
  validator.check(
    Number.isInteger(crashes.maxDebris) && crashes.maxDebris >= 1 && crashes.maxDebris <= 64,
    'crashes.maxDebris',
    'must be a whole number from 1 to 64',
  );
  validator.check(
    Number.isFinite(navigation.etaPaceFactor) && navigation.etaPaceFactor > 0 && navigation.etaPaceFactor <= 1,
    'navigation.etaPaceFactor',
    'must be greater than 0 and at most 1',
  );
  validator.check(
    content.weather.has(weather.initialWeatherId),
    'weather.initialWeatherId',
    `unknown weather "${weather.initialWeatherId}"`,
  );
  validator.check(
    content.weather.has(weather.clearWeatherId),
    'weather.clearWeatherId',
    `unknown weather "${weather.clearWeatherId}"`,
  );
  validator.boolean(weather.changes, 'weather.changes');
  validator.positiveNumber(weather.transitionSeconds, 'weather.transitionSeconds');
  validator.check(
    Number.isFinite(timeOfDay.latitudeDegrees) && Math.abs(timeOfDay.latitudeDegrees) <= 66,
    'timeOfDay.latitudeDegrees',
    'must be from -66 to 66 (the sun rises and sets every day)',
  );
  validator.check(
    Number.isFinite(timeOfDay.solarNoonHours) && timeOfDay.solarNoonHours >= 10 && timeOfDay.solarNoonHours <= 14,
    'timeOfDay.solarNoonHours',
    'must be from 10 to 14',
  );
  validator.positiveNumber(timeOfDay.gameSecondsPerSecond, 'timeOfDay.gameSecondsPerSecond');
  validator.check(
    Number.isFinite(timeOfDay.startMinutes) && timeOfDay.startMinutes >= 0 && timeOfDay.startMinutes < MINUTES_PER_DAY,
    'timeOfDay.startMinutes',
    'must be from 0 to under 1440',
  );
  validator.check(
    Number.isFinite(timeOfDay.dayFromDegrees) && timeOfDay.dayFromDegrees > 0 && timeOfDay.dayFromDegrees <= 30,
    'timeOfDay.dayFromDegrees',
    'must be greater than 0 and at most 30',
  );
  const levels = company.levelXp;
  validator.check(
    Array.isArray(levels) &&
      levels.length > 0 &&
      levels[0] === 0 &&
      levels.every((xp, index) => Number.isInteger(xp) && (index === 0 || xp > levels[index - 1]!)),
    'company.levelXp',
    'must start at 0 and rise strictly in whole numbers',
  );
  // Whatever needs a company level must need one the company can reach.
  const checkReachable = (id: string, requiredLevel: number | undefined, path: string): void => {
    validator.check(
      (requiredLevel ?? 1) <= levels.length,
      path,
      `"${id}" needs level ${requiredLevel}, but the company only has ${levels.length} levels`,
    );
  };
  content.missions.all.forEach((mission, index) => {
    checkReachable(mission.id, mission.requiredCompanyLevel, `content.missions[${index}].requiredCompanyLevel`);
  });
  content.vehicles.all.forEach((vehicle, index) => {
    checkReachable(vehicle.id, vehicle.requiredCompanyLevel, `content.vehicles[${index}].requiredCompanyLevel`);
  });
  content.upgrades.all.forEach((upgrade, upgradeIndex) => {
    upgrade.levels.forEach((level, index) => {
      checkReachable(
        upgrade.id,
        level.requiredCompanyLevel,
        `content.upgrades[${upgradeIndex}].levels[${index}].requiredCompanyLevel`,
      );
    });
  });
  content.events.all.forEach((event, index) => {
    checkReachable(event.id, event.requiredCompanyLevel, `content.events[${index}].requiredCompanyLevel`);
  });
  content.drivers.all.forEach((driver, index) => {
    checkReachable(driver.id, driver.requiredCompanyLevel, `content.drivers[${index}].requiredCompanyLevel`);
  });
  content.facilities.all.forEach((facility, facilityIndex) => {
    facility.levels.forEach((level, index) => {
      checkReachable(
        facility.id,
        level.requiredCompanyLevel,
        `content.facilities[${facilityIndex}].levels[${index}].requiredCompanyLevel`,
      );
    });
    // The job board holds at most a dozen contracts of the day, the facilities' extra ones included.
    if (facility.effect === 'extraContracts') {
      const most = Math.max(...facility.levels.map((level) => level.value));
      validator.check(
        missions.dailyContracts.count + most <= 12,
        `content.facilities[${facilityIndex}].levels`,
        `"${facility.id}" adds up to ${most} contracts to the ${missions.dailyContracts.count} of the day: more than 12`,
      );
    }
  });
  const slots = fleet.garageSlots;
  validator.check(
    Array.isArray(slots) &&
      Array.isArray(levels) &&
      slots.length === levels.length &&
      slots.every((count, index) => Number.isInteger(count) && count >= 1 && (index === 0 || count >= slots[index - 1]!)),
    'fleet.garageSlots',
    'must give each company level a whole number of trucks, 1 or more, never fewer than the level before',
  );
  validator.positiveNumber(fleet.averageSpeedKmh, 'fleet.averageSpeedKmh');
  validator.check(
    Number.isFinite(fleet.handlingSeconds) && fleet.handlingSeconds >= 0,
    'fleet.handlingSeconds',
    'must be 0 or more',
  );
  validator.check(
    Number.isFinite(fleet.payFactor) && fleet.payFactor > 0 && fleet.payFactor <= 2,
    'fleet.payFactor',
    'must be greater than 0 and at most 2',
  );
  validator.fraction(fleet.incidentDamage, 'fleet.incidentDamage');
  validator.check(
    Number.isFinite(fleet.repairAtDamage) && fleet.repairAtDamage > 0 && fleet.repairAtDamage <= 1,
    'fleet.repairAtDamage',
    'must be greater than 0 and at most 1',
  );
  validator.positiveNumber(fleet.repairSeconds, 'fleet.repairSeconds');
  validator.check(
    Number.isFinite(fleet.awayHours) && fleet.awayHours >= 0 && fleet.awayHours <= 24,
    'fleet.awayHours',
    'must be from 0 to 24',
  );
  validateRivals(validator, rivals);
  validator.nonNegativeInteger(newGame.startingCredits, 'newGame.startingCredits');
  validator.check(
    content.vehicles.has(newGame.startingVehicleId),
    'newGame.startingVehicleId',
    `unknown vehicle "${newGame.startingVehicleId}"`,
  );
  validator.check(
    content.maps.has(newGame.startingMapId),
    'newGame.startingMapId',
    `unknown map "${newGame.startingMapId}"`,
  );
  validateMonetization(validator, monetization);
  validator.check(dailyReward.credits.length > 0, 'dailyReward.credits', 'must have at least one day');
  dailyReward.credits.forEach((credits, index) => validator.positiveInteger(credits, `dailyReward.credits[${index}]`));
  validator.fraction(dailyReward.levelBonus, 'dailyReward.levelBonus');
  validator.nonNegativeInteger(dailyReward.bonusLevels, 'dailyReward.bonusLevels');
  validateCrates(validator, crates);
  validator.check(
    company.levelRewards.length === levels.length - 1,
    'company.levelRewards',
    'must give each level from the second a reward',
  );
  company.levelRewards.forEach((reward, index) => {
    validator.positiveInteger(reward.credits, `company.levelRewards[${index}].credits`);
    validator.check(isCrateTier(reward.crate), `company.levelRewards[${index}].crate`, `unknown crate "${String(reward.crate)}"`);
  });
  validator.check(
    Number.isFinite(company.rentCapHours) && company.rentCapHours > 0 && company.rentCapHours <= 72,
    'company.rentCapHours',
    'must be above 0 and at most 72',
  );
  for (const season of SEASONS) {
    validator.fraction(skyWonders.auroraChance[season], `skyWonders.auroraChance.${season}`);
  }
  validator.positiveNumber(skyWonders.meteorCountSeconds, 'skyWonders.meteorCountSeconds');
  validator.positiveNumber(config.roadDirt.dryKilometers, 'roadDirt.dryKilometers');
  for (const key of ['wetFactor', 'snowFactor', 'offRoadFactor'] as const) {
    validator.check(Number.isFinite(config.roadDirt[key]) && config.roadDirt[key] >= 1, `roadDirt.${key}`, 'must be 1 or more');
  }
  const eclipses = skyWonders.eclipses;
  validator.fraction(eclipses.solarChance, 'skyWonders.eclipses.solarChance');
  validator.fraction(eclipses.lunarChance, 'skyWonders.eclipses.lunarChance');
  for (const key of [
    'solarPartialMinutes',
    'solarTotalMinutes',
    'lunarPenumbralMinutes',
    'lunarPartialMinutes',
    'lunarTotalMinutes',
  ] as const) {
    validator.positiveNumber(eclipses[key], `skyWonders.eclipses.${key}`);
  }
  validator.check(
    eclipses.solarPartialMinutes * 2 + eclipses.solarTotalMinutes <= 240 &&
      (eclipses.lunarPenumbralMinutes + eclipses.lunarPartialMinutes) * 2 + eclipses.lunarTotalMinutes <= 360,
    'skyWonders.eclipses',
    'must fit the sun\'s within four hours and the moon\'s within six, so the sun and the full moon stay up through them',
  );
  validator.positiveInteger(research.pointsPerDelivery, 'research.pointsPerDelivery');
  validator.nonNegativeInteger(research.perfectBonusPoints, 'research.perfectBonusPoints');
  validator.nonNegativeInteger(roadPass.firstSeasonDay, 'roadPass.firstSeasonDay');
  for (const key of ['seasonDays', 'pointsPerTier', 'creditsPerPoint', 'questPoints'] as const) {
    validator.positiveInteger(roadPass[key], `roadPass.${key}`);
  }
  validator.nonNegativeInteger(roadPass.leastDeliveryPoints, 'roadPass.leastDeliveryPoints');
  validator.check(roadPass.freeRewards.length > 0, 'roadPass.freeRewards', 'must have a tier at least');
  roadPass.freeRewards.forEach((reward, index) => {
    const path = `roadPass.freeRewards[${index}]`;
    switch (reward.kind) {
      case 'credits':
      case 'parts':
        validator.positiveInteger(reward.amount, `${path}.amount`);
        break;
      case 'crate':
        validator.check(isCrateTier(reward.tier), `${path}.tier`, 'must be a crate tier');
        break;
      case 'booster':
        validator.check((BOOSTER_KINDS as readonly string[]).includes(reward.booster), `${path}.booster`, 'must be a booster');
        break;
      default:
        validator.check(false, `${path}.kind`, 'must be credits, parts, a crate or a booster');
    }
  });
  roadPass.premiumTiers.forEach((tier, index) => {
    validator.check(
      Number.isInteger(tier) && tier >= 1 && tier <= roadPass.freeRewards.length && (index === 0 || tier > roadPass.premiumTiers[index - 1]!),
      `roadPass.premiumTiers[${index}]`,
      'must be a tier of the pass, after the one before',
    );
  });
  for (const key of ['firstAfterSeconds', 'speed', 'mostSeconds', 'rideMeters', 'leastSpeed', 'creditsPerKm', 'leastRiddenMeters'] as const) {
    validator.positiveNumber(convoy[key], `convoy.${key}`);
  }
  for (const key of ['gapSeconds', 'aheadMeters', 'routeMeters'] as const) {
    const [least, most] = convoy[key];
    validator.check(least > 0 && most >= least, `convoy.${key}`, 'must be a range above 0, the least first');
  }
  for (const key of [
    'firstAfterSeconds',
    'waitSeconds',
    'behindMeters',
    'pickUpMeters',
    'stopSpeed',
    'stopSeconds',
    'dropMeters',
    'baseFare',
    'farePerKm',
    'xp',
  ] as const) {
    validator.positiveNumber(hitchhikers[key], `hitchhikers.${key}`);
  }
  for (const key of ['gapSeconds', 'aheadMeters', 'tripMeters'] as const) {
    const [least, most] = hitchhikers[key];
    validator.check(least > 0 && most >= least, `hitchhikers.${key}`, 'must be a range above 0, the least first');
  }
  for (const key of [
    'stops',
    'townReachMeters',
    'longestMeters',
    'seats',
    'fareCredits',
    'stopRadiusMeters',
    'stopSpeed',
    'doorSeconds',
    'secondsPerPerson',
    'timetablePace',
    'lateGraceSeconds',
    'gentlePull',
    'comfortPerPull',
    'comfortPerKnock',
    'xpPerPassenger',
  ] as const) {
    validator.positiveNumber(coachLines[key], `coachLines.${key}`);
  }
  validator.check(coachLines.stops >= 2, 'coachLines.stops', 'must be the station and at least one town');
  for (const key of ['reachMeters', 'longestMeters', 'fareCredits'] as const) {
    validator.positiveNumber(coachLines.city[key], `coachLines.city.${key}`);
  }
  validator.check(coachLines.city.stops >= 4, 'coachLines.city.stops', 'must be the station, two shelters or more and the station again');
  validator.positiveNumber(coachLines.charter.fareCredits, 'coachLines.charter.fareCredits');
  validator.positiveNumber(coachLines.charter.matchHours, 'coachLines.charter.matchHours');
  validator.check(
    coachLines.charter.fromHour >= 0 &&
      coachLines.charter.fromHour < coachLines.charter.kickOffHour &&
      coachLines.charter.kickOffHour + coachLines.charter.matchHours <= 24,
    'coachLines.charter',
    'must open before kick-off, the match over by midnight',
  );
  validator.check(
    coachLines.waiting[0] >= 0 && coachLines.waiting[1] >= coachLines.waiting[0],
    'coachLines.waiting',
    'must be a range from 0 up, the least first',
  );
  for (const key of ['alightShare', 'onTimeBonusShare', 'comfortBonusShare'] as const) {
    validator.check(coachLines[key] >= 0 && coachLines[key] <= 1, `coachLines.${key}`, 'must be a share, 0 to 1');
  }
  validator.positiveNumber(races.countdownSeconds, 'races.countdownSeconds');
  validator.check(
    races.rivalSkills.length > 0 && races.rivalSkills.every((skill) => skill > 0 && skill <= 1.5),
    'races.rivalSkills',
    'must be shares of the pace, above 0',
  );
  for (const key of ['topSpeed', 'corner', 'accelerate', 'brake'] as const) {
    validator.positiveNumber(races.pace[key], `races.pace.${key}`);
  }
  validator.check(
    races.podiumCrates.length <= races.rivalSkills.length + 1 && races.podiumCrates.every(isCrateTier),
    'races.podiumCrates',
    'must be crate tiers, no more than the places in a race',
  );
  for (const key of ['findCredits', 'findXp', 'puzzleCredits', 'puzzleXp', 'puzzleMinMoves', 'washCredits', 'racesPerDay'] as const) {
    validator.check(Number.isInteger(places[key]) && places[key] > 0, `places.${key}`, 'must be a whole number above 0');
  }
  validator.positiveNumber(places.washSeconds, 'places.washSeconds');
  validator.check(places.washCleanShare > 0 && places.washCleanShare <= 1, 'places.washCleanShare', 'must be above 0, at most 1');
  for (const key of ['creditsPerPoint', 'fleetCreditsPerPoint', 'rivalPointsPerTruck'] as const) {
    validator.positiveNumber(weeklyCup[key], `weeklyCup.${key}`);
  }
  validator.nonNegativeInteger(weeklyCup.leastDeliveryPoints, 'weeklyCup.leastDeliveryPoints');
  for (const personality of RIVAL_PERSONALITIES) {
    validator.positiveNumber(weeklyCup.mannerFactors[personality], `weeklyCup.mannerFactors.${personality}`);
  }
  validator.check(
    weeklyCup.rivalLuck[0] > 0 && weeklyCup.rivalLuck[1] >= weeklyCup.rivalLuck[0],
    'weeklyCup.rivalLuck',
    'must be a range above 0, the least first',
  );
  weeklyCup.rewards.forEach((reward, index) => {
    validator.nonNegativeInteger(reward.credits, `weeklyCup.rewards[${index}].credits`);
    validator.check(reward.crate === null || isCrateTier(reward.crate), `weeklyCup.rewards[${index}].crate`, 'must be a crate tier or null');
  });
  validator.positiveNumber(usedTrucks.refreshHours, 'usedTrucks.refreshHours');
  validator.nonNegativeInteger(usedTrucks.offers, 'usedTrucks.offers');
  validator.fraction(usedTrucks.paintChance, 'usedTrucks.paintChance');
  validator.fraction(usedTrucks.upgradeChance, 'usedTrucks.upgradeChance');
  for (const key of ['discount', 'damage'] as const) {
    const [least, most] = usedTrucks[key];
    validator.check(least >= 0 && most <= 1 && most >= least, `usedTrucks.${key}`, 'must be a range within 0 to 1, the least first');
  }
  validator.check(
    usedTrucks.odometerKm[0] >= 0 && usedTrucks.odometerKm[1] >= usedTrucks.odometerKm[0],
    'usedTrucks.odometerKm',
    'must be a range from 0, the least first',
  );
  for (const key of ['cameraReachMeters', 'workZoneLimitKmh', 'workZoneDetourMeters', 'strandedFirstSeconds', 'strandedSeconds', 'strandedBehindMeters', 'helpMeters', 'helpSpeed', 'helpSeconds'] as const) {
    validator.positiveNumber(roadEvents[key], `roadEvents.${key}`);
  }
  for (const key of ['fineBase', 'finePerKmh', 'fineMost', 'redLightFine', 'helpReward', 'helpRewardPerLevel'] as const) {
    validator.nonNegativeInteger(roadEvents[key], `roadEvents.${key}`);
  }
  validator.nonNegativeInteger(roadEvents.workZonesPerDay, 'roadEvents.workZonesPerDay');
  validator.check(roadEvents.toleranceKmh >= 0, 'roadEvents.toleranceKmh', 'must be 0 or more');
  validator.fraction(roadEvents.toleranceShare, 'roadEvents.toleranceShare');
  validator.fraction(roadEvents.safeDrivingShare, 'roadEvents.safeDrivingShare');
  for (const key of ['strandedGapSeconds', 'strandedAheadMeters'] as const) {
    const [least, most] = roadEvents[key];
    validator.check(least > 0 && most >= least, `roadEvents.${key}`, 'must be a range above 0, the least first');
  }
  validator.positiveNumber(cityLife.firstAfterSeconds, 'cityLife.firstAfterSeconds');
  validator.check(
    cityLife.gapSeconds[0] > 0 && cityLife.gapSeconds[1] >= cityLife.gapSeconds[0],
    'cityLife.gapSeconds',
    'must be a range above 0, the least first',
  );
  for (const kind of CITY_INCIDENT_KINDS) {
    validator.check(cityLife.weights[kind] >= 0, `cityLife.weights.${kind}`, 'must be 0 or more');
    validator.positiveNumber(cityLife.durationSeconds[kind], `cityLife.durationSeconds.${kind}`);
  }
  validator.check(
    cityLife.nearMeters > 0 && cityLife.farMeters > cityLife.nearMeters,
    'cityLife.farMeters',
    'must be beyond nearMeters, both above 0',
  );
  validator.positiveNumber(cityLife.chaseSpeed, 'cityLife.chaseSpeed');
  validator.positiveInteger(review.firstAfterDeliveries, 'review.firstAfterDeliveries');
  validator.fraction(review.maxCargoDamage, 'review.maxCargoDamage');
  validator.positiveInteger(review.daysBetween, 'review.daysBetween');
  validator.nonNegativeInteger(review.maxAsks, 'review.maxAsks');
  validator.check(
    reminders.dailyRewardDays.every((day, index) => Number.isInteger(day) && day >= 1 && day > (reminders.dailyRewardDays[index - 1] ?? 0)),
    'reminders.dailyRewardDays',
    'must be whole days from 1, rising',
  );
  validator.check(
    Number.isInteger(reminders.earliestHour) &&
      Number.isInteger(reminders.latestHour) &&
      reminders.earliestHour >= 0 &&
      reminders.earliestHour < reminders.latestHour &&
      reminders.latestHour <= 23,
    'reminders.latestHour',
    'must be a whole hour after earliestHour, both 0 to 23',
  );
  validator.positiveNumber(reminders.freeCrateMinHours, 'reminders.freeCrateMinHours');
  validator.check(isLogLevel(debug.logLevel), 'debug.logLevel', `unknown log level "${debug.logLevel}"`);
  validator.boolean(debug.showPerfOverlay, 'debug.showPerfOverlay');
  return validator.issues;
}

function validateMonetization(validator: Validator, monetization: GameConfig['monetization']): void {
  validator.fraction(monetization.deliveryBonusShare, 'monetization.deliveryBonusShare');
  validator.positiveInteger(monetization.deliveryBonusMinCredits, 'monetization.deliveryBonusMinCredits');
  validator.check(
    Number.isInteger(monetization.deliveryBonusMaxCredits) &&
      monetization.deliveryBonusMaxCredits >= monetization.deliveryBonusMinCredits,
    'monetization.deliveryBonusMaxCredits',
    'must be a whole number, at least deliveryBonusMinCredits',
  );
  validator.check(
    Number.isFinite(monetization.serviceDiscount) && monetization.serviceDiscount > 0 && monetization.serviceDiscount < 1,
    'monetization.serviceDiscount',
    'must be greater than 0 and less than 1',
  );
  validator.nonNegativeInteger(monetization.serviceDiscountsPerDay, 'monetization.serviceDiscountsPerDay');
  validator.nonNegativeInteger(monetization.interstitialFirstAfterDeliveries, 'monetization.interstitialFirstAfterDeliveries');
  validator.positiveInteger(monetization.interstitialEveryDeliveries, 'monetization.interstitialEveryDeliveries');
  validator.check(
    Number.isFinite(monetization.interstitialMinSeconds) && monetization.interstitialMinSeconds >= 0,
    'monetization.interstitialMinSeconds',
    'must be zero or more',
  );
  validator.check(
    monetization.earningsBoostShare > 0 && monetization.earningsBoostShare <= 1,
    'monetization.earningsBoostShare',
    'must be greater than 0 and at most 1',
  );
  validator.positiveInteger(monetization.earningsBoostMinutes, 'monetization.earningsBoostMinutes');
  validator.check(isCrateTier(monetization.adCrate), 'monetization.adCrate', `unknown crate "${String(monetization.adCrate)}"`);
  validator.nonNegativeInteger(monetization.adCratesPerDay, 'monetization.adCratesPerDay');
}

function validateCrates(validator: Validator, crates: GameConfig['crates']): void {
  for (const tier of CRATE_TIERS) {
    const config = crates.tiers[tier];
    const [least, most] = config.credits;
    validator.check(
      Number.isInteger(least) && Number.isInteger(most) && least > 0 && most >= least,
      `crates.tiers.${tier}.credits`,
      'must be two whole numbers above 0, the second at least the first',
    );
    validator.fraction(config.paintChance, `crates.tiers.${tier}.paintChance`);
    for (const rarity of PAINT_RARITIES) {
      const weight = config.rarityWeights[rarity];
      validator.check(Number.isFinite(weight) && weight >= 0, `crates.tiers.${tier}.rarityWeights.${rarity}`, 'must be 0 or more');
    }
  }
  for (const tier of CRATE_TIERS) {
    const config = crates.tiers[tier];
    const [fewest, most] = config.parts;
    validator.fraction(config.partsChance, `crates.tiers.${tier}.partsChance`);
    validator.check(
      Number.isInteger(fewest) && Number.isInteger(most) && fewest >= 1 && most >= fewest,
      `crates.tiers.${tier}.parts`,
      'must be two whole numbers from 1, the second at least the first',
    );
    validator.fraction(config.boosterChance, `crates.tiers.${tier}.boosterChance`);
    validator.check(
      Number.isFinite(crates.freeCrateWeights[tier]) && crates.freeCrateWeights[tier] >= 0,
      `crates.freeCrateWeights.${tier}`,
      'must be 0 or more',
    );
  }
  validator.check(
    CRATE_TIERS.some((tier) => crates.freeCrateWeights[tier] > 0),
    'crates.freeCrateWeights',
    'must give at least one tier a chance',
  );
  validator.positiveNumber(crates.freeCrateHours, 'crates.freeCrateHours');
  validator.check(isCrateTier(crates.questBonusCrate), 'crates.questBonusCrate', `unknown crate "${String(crates.questBonusCrate)}"`);
  validator.positiveInteger(crates.partCredits, 'crates.partCredits');
  validator.fraction(crates.boosters.payShare, 'crates.boosters.payShare');
  validator.positiveInteger(crates.boosters.payDeliveries, 'crates.boosters.payDeliveries');
  validator.positiveInteger(crates.boosters.xpDeliveries, 'crates.boosters.xpDeliveries');
  for (const kind of BOOSTER_KINDS) {
    const weight = crates.boosters.weights[kind];
    validator.check(Number.isFinite(weight) && weight >= 0, `crates.boosters.weights.${kind}`, 'must be 0 or more');
  }
  const streak = crates.perfectStreak;
  validator.positiveInteger(streak.bronzeEvery, 'crates.perfectStreak.bronzeEvery');
  validator.positiveInteger(streak.silverEvery, 'crates.perfectStreak.silverEvery');
  validator.positiveInteger(streak.goldEvery, 'crates.perfectStreak.goldEvery');
  validator.check(isCrateTier(crates.dailyCrate), 'crates.dailyCrate', `unknown crate "${String(crates.dailyCrate)}"`);
  validator.check(isCrateTier(crates.dailyStreakCrate), 'crates.dailyStreakCrate', `unknown crate "${String(crates.dailyStreakCrate)}"`);
}
