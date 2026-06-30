/** Peg-deviation alert stored in localStorage. */
export type PegAlert = {
  ticker: string;
  /** Absolute peg deviation threshold in basis points (e.g. 20 = ±0.20% from $1) */
  thresholdBps: number;
  /** Whether to alert when deviation goes ABOVE or BELOW the threshold */
  direction: 'above' | 'below';
  createdAt: number; // ms timestamp
};

const KEY = 'stablecoinintel:peg-alerts';

export function loadAlerts(): PegAlert[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as PegAlert[];
  } catch {
    return [];
  }
}

export function saveAlert(alert: PegAlert): void {
  const existing = loadAlerts().filter(a => a.ticker !== alert.ticker);
  localStorage.setItem(KEY, JSON.stringify([...existing, alert]));
}

export function removeAlert(ticker: string): void {
  const existing = loadAlerts().filter(a => a.ticker !== ticker);
  localStorage.setItem(KEY, JSON.stringify(existing));
}

export function getAlert(ticker: string): PegAlert | undefined {
  return loadAlerts().find(a => a.ticker === ticker);
}

/** Check if a peg deviation (in bps) should fire an alert. */
export function shouldFireAlert(alert: PegAlert, currentBps: number): boolean {
  const abs = Math.abs(currentBps);
  return abs >= alert.thresholdBps;
}

/** Request browser notification permission. Returns true if granted. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  const result = await Notification.requestPermission();
  return result === 'granted';
}

/** Fire a browser notification for a peg deviation breach. */
export function fireDepegNotification(ticker: string, currentBps: number): void {
  if (Notification.permission !== 'granted') return;
  const direction = currentBps > 0 ? 'above' : 'below';
  const pct = (Math.abs(currentBps) / 100).toFixed(2);
  new Notification(`⚠️ ${ticker} peg alert`, {
    body: `${ticker} is ${pct}% ${direction} its $1 peg`,
    icon: '/favicon.ico',
    tag: `peg-alert-${ticker}`,
  });
}
