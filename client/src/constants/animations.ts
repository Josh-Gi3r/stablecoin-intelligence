/**
 * Animation constants for Stablecoin Intelligence platform
 * Centralized configuration for timing, speeds, and animation sequences
 */

// Ticker animation
export const TICKER_SCROLL_SPEED = 0.25; // stablecoin price ticker speed (top bar)
export const TICKER_SCROLL_INTERVAL = 30; // milliseconds
export const TICKER_SCROLL_RESET = -800;

// Swap animation
export const TYPING_SEQUENCE = [0, 1, 10, 100, 1000];
export const TYPING_INTERVAL = 200; // milliseconds
export const BRZ_CONVERSION_RATE = 5.32; // 1 USDC = 5.32 BRZ
export const BUTTON_PRESS_DELAY = 500; // milliseconds
export const SUCCESS_DISPLAY_DURATION = 3000; // milliseconds
export const ANIMATION_RESET_DELAY = 5000; // milliseconds

// Scroll effects
export const PARALLAX_SPEED = 0.5;
export const FADE_IN_THRESHOLD = 100; // pixels from viewport

// Loading states
export const SKELETON_ANIMATION_DURATION = 1500; // milliseconds
export const DEBOUNCE_DELAY = 300; // milliseconds
