import dashboardRealUrl from '../assets/screenshots/meridian-dashboard-real.png';
import discoverRealUrl from '../assets/screenshots/meridian-discover-real.png';
import validateRealUrl from '../assets/screenshots/meridian-validate-real.png';
import decisionsRealUrl from '../assets/screenshots/meridian-decisions-real.png';

export type ProductScreenshotId = 'dashboard' | 'discover' | 'validate' | 'decisions';

export interface ProductScreenshotAsset {
  id: ProductScreenshotId;
  tabLabel: string;
  title: string;
  caption: string;
  src: string;
  alt: string;
  target: 'overview' | 'discover' | 'validate' | 'decisions';
  ctaLabel: string;
}

/**
 * Actual screenshots captured from the live running Meridian application
 * (1440x900 desktop viewport, local preview state, zero mocked charts or logos).
 */
export const PRODUCT_SCREENSHOTS: Record<ProductScreenshotId, ProductScreenshotAsset> = {
  dashboard: {
    id: 'dashboard',
    tabLabel: 'Dashboard',
    title: 'Action dashboard',
    caption: 'Live work queue across saved opportunities, active experiments, and decisions due for review.',
    src: dashboardRealUrl,
    alt: 'Actual screenshot of the Meridian action dashboard showing real saved counts, experiments due soon, and decisions awaiting evidence',
    target: 'overview',
    ctaLabel: 'Jump to live dashboard',
  },
  discover: {
    id: 'discover',
    tabLabel: 'Research library',
    title: 'Structured opportunity briefs',
    caption: '67 opportunity briefs filterable by industry, buyer, problem type, geography, and evidence strength.',
    src: discoverRealUrl,
    alt: 'Actual screenshot of the Meridian Research library showing structured opportunity briefs, review counts, and evidence filters',
    target: 'discover',
    ctaLabel: 'Open Research library',
  },
  validate: {
    id: 'validate',
    tabLabel: 'Validation workspace',
    title: '8-section validation brief',
    caption: 'Separate sourced facts, estimates, and assumptions across problem, market, competitors, tests, and decision.',
    src: validateRealUrl,
    alt: 'Actual screenshot of the Meridian Validation workspace displaying an 8-section structured brief and assumption counts',
    target: 'validate',
    ctaLabel: 'Open Validation workspace',
  },
  decisions: {
    id: 'decisions',
    tabLabel: 'Decision journal',
    title: 'Decision journal & snapshots',
    caption: 'Lock original assumptions, log what changed with review dates, and preserve earlier decision snapshots.',
    src: decisionsRealUrl,
    alt: 'Actual screenshot of the Meridian Decision journal showing a logged decision entry, original assumption, what changed, and next review date',
    target: 'decisions',
    ctaLabel: 'Open Decision journal',
  },
};

export const PRODUCT_SCREENSHOT_LIST: readonly ProductScreenshotAsset[] = [
  PRODUCT_SCREENSHOTS.dashboard,
  PRODUCT_SCREENSHOTS.discover,
  PRODUCT_SCREENSHOTS.validate,
  PRODUCT_SCREENSHOTS.decisions,
] as const;
