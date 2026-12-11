// js/utils/Debug.js
// Centralized debug logging utility for Paint application.
// Set DEBUG=true in the environment or via window.DEBUG = true to enable.
// Logs are only output when DEBUG is true, preventing noise in production.

/** Global debug flag — set to true to enable all DEBUG logs. */
export let DEBUG = false;

/** Enable debug logging globally. */
export const enable = () => { DEBUG = true; };

/** Disable debug logging globally. */
export const disable = () => { DEBUG = false; };

/** Check if debug is currently enabled. */
const isEnabled = () => DEBUG;

/** Log only when debug is enabled. */
export const log = (...args) => {
  if (isEnabled()) {
    console.log(...args);
  }
};

/** Log only when debug is enabled (with tag). */
export const logTag = (tag, ...args) => {
  if (isEnabled()) {
    console.log(`[PAINT:${tag}]`, ...args);
  }
};