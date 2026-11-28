import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import type { Logger } from '../../core/logging/Logger';
import { isProductId, type ProductId } from '../../data/config/products';
import type { PurchaseOutcome, PurchaseStore, StoreProduct } from '../../systems/monetization/PurchaseStore';

/** A transaction as the plugin hands it over from StoreKit (the fields read here). */
export interface AppStoreTransaction {
  readonly productIdentifier?: string | null;
  readonly revocationDate?: string;
}

/** The App Store in the iPhone app, with what it adds to a PurchaseStore: hearing of purchases made outside the game. */
export interface AppStoreStore extends PurchaseStore {
  /**
   * `listener` hears of a purchase that completed outside the purchase sheet (Ask to Buy approved, a payment checked
   * later, a refund): what the player owns is then read again.
   */
  onChange(listener: () => void): void;
}

/**
 * The App Store in the iPhone app (@capgo/native-purchases, StoreKit 2), for MonetizationService. The same six one-time
 * products as on Google Play (data/config/products.ts), each a non-consumable in App Store Connect under the game's id
 * with a `roadhaul.` prefix (appStoreProductId: App Store product ids are unique across the developer account, and
 * `remove_ads` and `supporter_pack` are other apps' already). Only this module sees the App Store's ids: the game,
 * its saved state and its shop keep their own. Each product is bought once, kept for good, read back from StoreKit's
 * current entitlements at every start (a refund or a revoked family-shared purchase drops out of them). The plugin
 * finishes each transaction as it is made. "Restore purchases" asks the App Store to sync this account's purchases first (`sync`, AppStore.sync: it may ask the player to sign in).
 *
 * The entry point loads this module only in the iPhone app.
 */
export async function appStoreBilling(logger: Logger): Promise<AppStoreStore | null> {
  try {
    const { isBillingSupported } = await NativePurchases.isBillingSupported();
    return isBillingSupported ? new AppStoreBilling() : null;
  } catch (error) {
    logger.warn('The App Store is not available.', error);
    return null;
  }
}

class AppStoreBilling implements AppStoreStore {
  readonly enabled = true;

  async products(ids: readonly ProductId[]): Promise<readonly StoreProduct[]> {
    const { products } = await NativePurchases.getProducts({ productIdentifiers: ids.map(appStoreProductId), productType: PURCHASE_TYPE.INAPP });
    // In the order asked for; a product not set up (or not cleared for sale) in App Store Connect is left out.
    return ids.flatMap((id) => {
      const product = products.find((candidate) => gameProductId(candidate.identifier) === id);
      return product === undefined ? [] : [{ id, price: product.priceString }];
    });
  }

  async purchase(id: ProductId): Promise<PurchaseOutcome> {
    try {
      // StoreKit resolves a paid purchase only; one owned already comes back as it is, at no charge.
      const transaction = await NativePurchases.purchaseProduct({ productIdentifier: appStoreProductId(id), productType: PURCHASE_TYPE.INAPP, quantity: 1 });
      return gameProductId(transaction.productIdentifier) === id && transaction.revocationDate === undefined ? 'purchased' : 'failed';
    } catch (error) {
      return appStoreOutcome(error);
    }
  }

  async owned(): Promise<readonly ProductId[]> {
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP, onlyCurrentEntitlements: true });
    return ownedProducts(purchases);
  }

  async sync(): Promise<void> {
    await NativePurchases.restorePurchases();
  }

  onChange(listener: () => void): void {
    void NativePurchases.addListener('transactionUpdated', (transaction) => {
      if (gameProductId(transaction.productIdentifier) !== null) {
        listener();
      }
    });
  }
}

/** The prefix of the game's product ids in App Store Connect. */
const APP_STORE_PREFIX = 'roadhaul.';

/** A product's id in App Store Connect: the game's id with the prefix (`remove_ads` is `roadhaul.remove_ads`). */
export function appStoreProductId(id: ProductId): string {
  return APP_STORE_PREFIX + id;
}

/** The game's id of an App Store product id, or null for one that is not the game's (unprefixed ones included). */
export function gameProductId(appStoreId: string | null | undefined): ProductId | null {
  if (typeof appStoreId !== 'string' || !appStoreId.startsWith(APP_STORE_PREFIX)) {
    return null;
  }
  const id = appStoreId.slice(APP_STORE_PREFIX.length);
  return isProductId(id) ? id : null;
}

/** The game's products among StoreKit's current entitlements, once each; refunded or revoked ones never count. */
export function ownedProducts(entitlements: readonly AppStoreTransaction[]): ProductId[] {
  const owned: ProductId[] = [];
  for (const transaction of entitlements) {
    const id = gameProductId(transaction.productIdentifier);
    if (id !== null && transaction.revocationDate === undefined && !owned.includes(id)) {
      owned.push(id);
    }
  }
  return owned;
}

/**
 * How a refused App Store purchase went, from the plugin's words (it passes StoreKit's outcome as its message):
 * "User cancelled", "Transaction pending" (Ask to Buy, or a payment the bank still checks), or a failure.
 */
export function appStoreOutcome(error: unknown): PurchaseOutcome {
  const message = typeof error === 'object' && error !== null ? (error as { message?: unknown }).message : error;
  const text = typeof message === 'string' ? message : '';
  if (/cancel/i.test(text)) {
    return 'cancelled';
  }
  return /pending/i.test(text) ? 'pending' : 'failed';
}
