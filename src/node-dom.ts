import DOMPurify from "dompurify";
import { JSDOM } from "jsdom";

let initialized = false;

/**
 * Initialize DOMPurify with a lightweight JSDOM window for Node.js runtimes.
 * Safe to call multiple times; no-op in browsers where DOMPurify is already supported.
 */
export function initNodeDom(): void {
  if (initialized || DOMPurify.isSupported) {
    initialized = true;
    return;
  }
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  Object.assign(DOMPurify, DOMPurify(dom.window));
  initialized = true;
}
