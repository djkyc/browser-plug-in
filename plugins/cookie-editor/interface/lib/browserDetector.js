import { Browsers } from './browsers.js';
import { Env } from './env.js';

/**
 * Detects information about the browser being used.
 */
export class BrowserDetector {
  /**
   * Constructs the BrowserDetector.
   */
  constructor() {
    this.namespace =
      (typeof browser !== 'undefined' ? browser : null) ||
      (typeof chrome !== 'undefined' ? chrome : null) ||
      (typeof window !== 'undefined' ? window.browser || window.chrome : null);
    this.supportSidePanel = false;

    try {
      this.supportSidePanel = typeof this.getApi().sidePanel !== 'undefined';
      console.info('SidePanel support: ', this.supportSidePanel);
    } catch {
      /* empty */
    }

    if (
      Env.browserName === '@@browser_name' ||
      !Object.values(Browsers).includes(Env.browserName)
    ) {
      Env.browserName = this.detectBrowserName();
    }
  }

  /**
   * Detects the browser at runtime when no build-time value is available.
   * @return {string} Browser name from Browsers.
   */
  detectBrowserName() {
    const userAgent =
      typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const brands =
      typeof navigator !== 'undefined' && navigator.userAgentData
        ? navigator.userAgentData.brands || []
        : [];
    const brandNames = brands.map(brand => brand.brand).join(' ');

    if (/Edg(?:e|A|iOS)?\//i.test(userAgent) || /Microsoft Edge/i.test(brandNames)) {
      return Browsers.Edge;
    }
    if (
      /Firefox\//i.test(userAgent) ||
      /Firefox/i.test(brandNames) ||
      typeof browser !== 'undefined'
    ) {
      return Browsers.Firefox;
    }
    if (/OPR\//i.test(userAgent) || /Opera/i.test(brandNames)) {
      return Browsers.Opera;
    }
    if (
      /Safari\//i.test(userAgent) &&
      !/Chrome\//i.test(userAgent) &&
      !/Chromium\//i.test(userAgent) &&
      !/Edg(?:e|A|iOS)?\//i.test(userAgent)
    ) {
      return Browsers.Safari;
    }
    return Browsers.Chrome;
  }

  /**
   * Get the main API container specific to the current browser.
   * @return {chrome|browser}
   */
  getApi() {
    return this.namespace;
  }

  /**
   * Checks if the current browser is Firefox.
   * @return {boolean} true if the current browser is Firefox, otherwise false.
   */
  isFirefox() {
    return Env.browserName === Browsers.Firefox;
  }

  /**
   * Checks if the current browser is Chrome.
   * @return {boolean} true if the current browser is Chrome, otherwise false.
   */
  isChrome() {
    return Env.browserName === Browsers.Chrome;
  }

  /**
   * Checks if the current browser is Edge.
   * @return {boolean} true if the current browser is Edge, otherwise false.
   */
  isEdge() {
    return Env.browserName === Browsers.Edge;
  }

  /**
   * Checks if the current browser is Safari.
   * @return {boolean} true if the current browser is Safari, otherwise false.
   */
  isSafari() {
    return Env.browserName === Browsers.Safari;
  }

  /**
   * Checks if the current browser supports the Sidepanel API.
   * @return {boolean} true if the current browser supports the Sidepanel API,
   *     otherwise false.
   */
  supportsSidePanel() {
    return this.supportSidePanel;
  }

  /**
   * Gets the current browser name.
   * @return {string} The browser name.
   */
  getBrowserName() {
    return Env.browserName;
  }

  /**
   * Overrides the detected browser name.
   * @param {string} browserName The new browser name to set.
   */
  overrideBrowserName(browserName) {
    Env.browserName = browserName;
  }
}
