import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { Loader2, CheckCircle2 } from "lucide-react";

interface InterviewNotifyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Short identifier of the interview / guest, used to tag the subscription. */
  topic: string;
  /** Display title shown to the user. */
  title: string;
  /** One-line subtitle. */
  subtitle?: string;
}

export function InterviewNotifyModal({ open, onOpenChange, topic, title, subtitle }: InterviewNotifyModalProps) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const register = trpc.waitlist.register.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      setTimeout(() => {
        setEmail("");
        setSubmitted(false);
        onOpenChange(false);
      }, 2500);
    },
    onError: (err) => {
      setError(err.message || "Something went wrong. Please try again.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email) return;
    register.mutate({
      email,
      name: `interview-notify:${topic}`,
      stablecoinChoice: topic,
      pageSource: "other",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px] bg-black text-white border-2 border-[#00D26A] rounded-none">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            {submitted ? "You're on the list" : title}
          </DialogTitle>
          {subtitle && !submitted && (
            <DialogDescription className="text-white/70 text-sm">{subtitle}</DialogDescription>
          )}
        </DialogHeader>

        {submitted ? (
          <div className="py-6 flex flex-col items-center gap-3 text-center">
            <CheckCircle2 className="w-12 h-12 text-[#00D26A]" />
            <p className="text-sm text-white/80">
              We'll email you the moment this interview drops.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div>
              <label htmlFor="notify-email" className="block text-[10px] font-bold uppercase tracking-widest text-white/60 mb-1.5">
                Email
              </label>
              <input
                id="notify-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-black border-2 border-white/30 focus:border-[#00D26A] text-white px-3 py-2 outline-none text-sm placeholder:text-white/30"
              />
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={register.isPending || !email}
              className="w-full inline-flex items-center justify-center gap-2 border-2 border-[#00D26A] bg-[#00D26A] text-black px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-transparent hover:text-[#00D26A] transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {register.isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Submitting…
                </>
              ) : (
                "Notify me when it launches"
              )}
            </button>

            <p className="text-[10px] text-white/40 text-center">
              Single email. No newsletter spam.
            </p>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
