import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCT_IDS } from '../../../src/data/config/products';
import { appStoreBilling, appStoreOutcome, appStoreProductId, gameProductId, ownedProducts } from '../../../src/platform/native/appStoreBilling';
import { MemoryLogger } from '../../support/MemoryLogger';

/** The App Store as the test sets it up: its products, the player's entitlements, the next answer and what was asked. */
const store = vi.hoisted(() => ({
  products: [] as { identifier: string; priceString: string }[],
  entitlements: [] as Record<string, unknown>[],
  nextPurchase: null as (() => Promise<Record<string, unknown>>) | null,
  synced: 0,
  syncFails: false,
  asked: [] as unknown[],
  updated: null as ((transaction: Record<string, unknown>) => void) | null,
}));

vi.mock('@capgo/native-purchases', () => ({
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
  NativePurchases: {
    isBillingSupported: () => Promise.resolve({ isBillingSupported: true }),
    getProducts: (options: unknown) => {
      store.asked.push(options);
      return Promise.resolve({ products: store.products });
    },
    purchaseProduct: (options: unknown) => {
      store.asked.push(options);
      return store.nextPurchase?.() ?? Promise.reject(new Error('No answer set'));
    },
    getPurchases: (options: unknown) => {
      store.asked.push(options);
      return Promise.resolve({ purchases: store.entitlements });
    },
    restorePurchases: () => {
      store.synced++;
      return store.syncFails ? Promise.reject(new Error('Not signed in')) : Promise.resolve();
    },
    addListener: (event: string, listener: (transaction: Record<string, unknown>) => void) => {
      if (event === 'transactionUpdated') {
        store.updated = listener;
      }
      return Promise.resolve({ remove: () => Promise.resolve() });
    },
  },
}));

describe('appStoreBilling', () => {
  beforeEach(() => {
    store.products = [];
    store.entitlements = [];
    store.nextPurchase = null;
    store.synced = 0;
    store.syncFails = false;
    store.asked = [];
    store.updated = null;
  });

  it('lists the products set up in App Store Connect, in the order asked for, with their prices', async () => {
    const appStore = (await appStoreBilling(new MemoryLogger()))!;
    store.products = [
      { identifier: 'roadhaul.road_pass', priceString: '$0.69' },
      { identifier: 'roadhaul.supporter_pack', priceString: '$1.49' },
      // Another app's product under the bare id is not the game's.
      { identifier: 'remove_ads', priceString: '$9.99' },
    ];

    expect(await appStore.products(['supporter_pack', 'remove_ads', 'road_pass'])).toEqual([
      { id: 'supporter_pack', price: '$1.49' },
      { id: 'road_pass', price: '$0.69' },
    ]);
    expect(store.asked[0]).toEqual({
      productIdentifiers: ['roadhaul.supporter_pack', 'roadhaul.remove_ads', 'roadhaul.road_pass'],
      productType: 'inapp',
    });
  });

  it('buys a product once and for good, and tells a cancelled, a waiting and a failed purchase apart', async () => {
    const appStore = (await appStoreBilling(new MemoryLogger()))!;

    store.nextPurchase = () => Promise.resolve({ transactionId: '7', productIdentifier: 'roadhaul.premium_paints' });
    expect(await appStore.purchase('premium_paints')).toBe('purchased');
    // The plugin finishes the transaction itself (StoreKit's word for acknowledging it).
    expect(store.asked[0]).toEqual({ productIdentifier: 'roadhaul.premium_paints', productType: 'inapp', quantity: 1 });

    store.nextPurchase = () => Promise.reject(new Error('User cancelled'));
    expect(await appStore.purchase('premium_paints')).toBe('cancelled');
    store.nextPurchase = () => Promise.reject(new Error('Transaction pending'));
    expect(await appStore.purchase('premium_paints')).toBe('pending');
    store.nextPurchase = () => Promise.reject(new Error('Cannot find product for id premium_paints'));
    expect(await appStore.purchase('premium_paints')).toBe('failed');
    store.nextPurchase = () => Promise.resolve({ transactionId: '8', productIdentifier: 'roadhaul.designs_neon' });
    expect(await appStore.purchase('premium_paints')).toBe('failed');
    // The bare id is not the game's product in App Store Connect.
    store.nextPurchase = () => Promise.resolve({ transactionId: '11', productIdentifier: 'premium_paints' });
    expect(await appStore.purchase('premium_paints')).toBe('failed');
  });

  it("reads what the player owns from StoreKit's current entitlements, and syncs only when asked", async () => {
    const appStore = (await appStoreBilling(new MemoryLogger()))!;
    store.entitlements = [
      { transactionId: '1', productIdentifier: 'roadhaul.designs_street' },
      { transactionId: '2', productIdentifier: 'roadhaul.remove_ads', revocationDate: '2026-11-20T10:00:00Z' },
      { transactionId: '3', productIdentifier: 'a_product_from_elsewhere' },
      { transactionId: '4', productIdentifier: 'roadhaul.designs_street' },
      { transactionId: '5', productIdentifier: 'supporter_pack' },
      { transactionId: '6', productIdentifier: 'roadhaul.not_a_product' },
    ];

    expect(await appStore.owned()).toEqual(['designs_street']);
    expect(store.asked[0]).toEqual({ productType: 'inapp', onlyCurrentEntitlements: true });
    expect(store.synced).toBe(0);

    await appStore.sync!();
    expect(store.synced).toBe(1);
    store.syncFails = true;
    await expect(appStore.sync!()).rejects.toThrow('Not signed in');
  });

  it('hears of a purchase of its products completed outside the purchase sheet', async () => {
    const appStore = (await appStoreBilling(new MemoryLogger()))!;
    let heard = 0;
    appStore.onChange(() => heard++);

    store.updated?.({ transactionId: '9', productIdentifier: 'roadhaul.road_pass' });
    store.updated?.({ transactionId: '10', productIdentifier: 'a_product_from_elsewhere' });
    store.updated?.({ transactionId: '11', productIdentifier: 'road_pass' });
    expect(heard).toBe(1);
  });
});

describe('ownedProducts and appStoreOutcome', () => {
  it('count each product once, never one taken back, and read the plugin\'s words', () => {
    expect(ownedProducts([{ productIdentifier: 'roadhaul.supporter_pack' }, { productIdentifier: null }, {}])).toEqual(['supporter_pack']);
    expect(appStoreOutcome({ message: 'User cancelled' })).toBe('cancelled');
    expect(appStoreOutcome(new Error('Transaction pending'))).toBe('pending');
    expect(appStoreOutcome('Unknown error')).toBe('failed');
    expect(appStoreOutcome(null)).toBe('failed');
  });
});

describe("the App Store's product ids", () => {
  it("are the game's ids with the roadhaul. prefix, and map back to them", () => {
    expect(PRODUCT_IDS.map(appStoreProductId)).toEqual([
      'roadhaul.remove_ads',
      'roadhaul.premium_paints',
      'roadhaul.designs_street',
      'roadhaul.designs_neon',
      'roadhaul.supporter_pack',
      'roadhaul.road_pass',
    ]);
    for (const id of PRODUCT_IDS) {
      expect(gameProductId(appStoreProductId(id))).toBe(id);
    }
  });

  it("leave out ids that are not the game's: bare, unknown, other prefixes or none", () => {
    for (const id of PRODUCT_IDS) {
      expect(gameProductId(id)).toBeNull();
    }
    for (const other of ['roadhaul.', 'roadhaul.unknown', 'roadhaul.roadhaul.remove_ads', 'gemart.remove_ads', 'RoadHaul.remove_ads', '', null, undefined]) {
      expect(gameProductId(other)).toBeNull();
    }
  });
});
