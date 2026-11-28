import { InAppReview } from '@capacitor-community/in-app-review';
import type { StoreReview } from '../../systems/review/ReviewService';

/**
 * The store's own rating sheet in the apps (@capacitor-community/in-app-review), for ReviewService: Google Play's in-app
 * review in the Android app, the App Store's (SKStoreReviewController) in the iPhone app. The store decides whether the
 * sheet shows (it limits how often) and never tells the game what the player did. The entry point loads this module
 * only in the apps.
 */
export function inAppReview(): StoreReview {
  return { enabled: true, request: () => InAppReview.requestReview() };
}
