import { useState, useEffect } from 'react';
import { Bell, BellRing, Trash2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import {
  saveAlert,
  removeAlert,
  getAlert,
  requestNotificationPermission,
  type PegAlert,
} from '@/lib/pegAlerts';

type Props = { ticker: string };

export default function PegAlertButton({ ticker }: Props) {
  const [open, setOpen] = useState(false);
  const [existing, setExisting] = useState<PegAlert | undefined>(() => getAlert(ticker));
  const [threshold, setThreshold] = useState<string>('20');
  const [email, setEmail] = useState<string>('');
  const [notifStatus, setNotifStatus] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  useEffect(() => {
    setExisting(getAlert(ticker));
  }, [ticker]);

  const setServerAlert = trpc.alerts.set.useMutation();
  const deleteServerAlert = trpc.alerts.delete.useMutation();

  async function handleSave() {
    const bps = Math.round(parseFloat(threshold));
    if (isNaN(bps) || bps <= 0) {
      toast.error('Enter a valid threshold');
      return;
    }

    // Always save to localStorage for browser notifications
    const alert: PegAlert = {
      ticker: ticker.toUpperCase(),
      thresholdBps: bps,
      direction: 'above',
      createdAt: Date.now(),
    };
    saveAlert(alert);
    setExisting(alert);

    // If email provided, also persist server-side for email delivery
    if (email.trim()) {
      try {
        await setServerAlert.mutateAsync({ email: email.trim(), ticker, thresholdBps: bps });
        toast.success(`Alert set — you'll receive email notifications at ${email.trim()}`);
      } catch {
        toast.success('Alert saved in browser. Add email for cross-device alerts.');
      }
    } else {
      // Request browser notification permission
      const granted = await requestNotificationPermission();
      setNotifStatus(granted ? 'granted' : 'denied');
      toast.success(`Alert set: notify when ${ticker} deviation exceeds ${bps} bps`);
    }

    setOpen(false);
  }

  async function handleRemove() {
    removeAlert(ticker);
    setExisting(undefined);
    if (email.trim()) {
      try {
        await deleteServerAlert.mutateAsync({ email: email.trim(), ticker });
      } catch { /* silent */ }
    }
    setOpen(false);
    toast('Alert removed');
  }

  const isActive = Boolean(existing);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          title={isActive ? `Alert active: ≥${existing?.thresholdBps} bps` : 'Set peg alert'}
          className={`border-2 border-black p-1.5 transition-all ${
            isActive
              ? 'bg-amber-400 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]'
              : 'bg-white hover:bg-gray-50 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none'
          }`}
        >
          {isActive
            ? <BellRing size={13} className="text-black" />
            : <Bell size={13} className="text-black" />
          }
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 rounded-none border-2 border-black p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
        <p className="font-mono text-sm font-bold uppercase mb-3">
          {isActive ? 'Peg alert active' : 'Set peg alert'}
        </p>

        {isActive ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Alerting when <span className="font-bold">{ticker}</span> deviates
              more than <span className="font-bold">{existing?.thresholdBps} bps</span> from $1.
            </p>
            {notifStatus === 'denied' && (
              <p className="text-xs text-amber-600 border border-amber-300 bg-amber-50 p-2">
                Browser notifications are blocked. Enable them in your browser settings.
              </p>
            )}
            <button
              onClick={handleRemove}
              className="flex items-center gap-2 text-sm text-red-600 hover:text-red-800 transition"
            >
              <Trash2 size={13} />
              Remove alert
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="font-mono text-xs uppercase text-gray-500 block mb-1">
                Threshold (basis points)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number" min="1" max="500"
                  value={threshold}
                  onChange={e => setThreshold(e.target.value)}
                  className="border-2 border-black px-2 py-1.5 font-mono text-sm w-24 focus:outline-none focus:ring-2 focus:ring-[#00D26A]"
                  placeholder="20"
                />
                <span className="text-xs text-gray-500">
                  = {(parseFloat(threshold || '0') / 100).toFixed(2)}%
                </span>
              </div>
            </div>

            <div>
              <label className="font-mono text-xs uppercase text-gray-500 block mb-1">
                Email (optional — for cross-device alerts)
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border-2 border-black px-2 py-1.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#00D26A]"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Leave blank for browser-only notifications
              </p>
            </div>

            {notifStatus === 'unsupported' && !email && (
              <p className="text-xs text-gray-500">
                Browser notifications not supported — enter an email to receive alerts.
              </p>
            )}

            <button
              onClick={handleSave}
              className="w-full border-2 border-black bg-[#00D26A] px-3 py-2 font-mono text-xs font-bold uppercase text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
            >
              Set alert
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
