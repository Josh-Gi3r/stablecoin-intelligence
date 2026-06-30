import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Loader2, CheckCircle2 } from "lucide-react";

type ActivePageSource = "home" | "news" | "swap" | "stablecoins" | "knowledge" | "other";
type ArchivedPageSource = "arbitrage" | "vaults" | "defi" | "intelligence" | "dashboard";

interface EarlyAccessModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageSource: ActivePageSource | ArchivedPageSource;
}

export function EarlyAccessModal({ open, onOpenChange, pageSource }: EarlyAccessModalProps) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [stablecoinChoice, setStablecoinChoice] = useState("");
  const [telegram, setTelegram] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const registerMutation = trpc.waitlist.register.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      // Reset form after 3 seconds and close modal
      setTimeout(() => {
        setEmail("");
        setName("");
        setStablecoinChoice("");
        setTelegram("");
        setSubmitted(false);
        onOpenChange(false);
      }, 3000);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Basic validation
    if (!email || !name) {
      return;
    }

    const activePageSources: ActivePageSource[] = ["home", "news", "swap", "stablecoins", "knowledge", "other"];
    const mappedSource: ActivePageSource = activePageSources.includes(pageSource as ActivePageSource)
      ? (pageSource as ActivePageSource)
      : "other";

    registerMutation.mutate({
      email,
      name,
      stablecoinChoice: stablecoinChoice || undefined,
      telegram: telegram || undefined,
      pageSource: mappedSource,
    });
  };

  const popularStablecoins = [
    "USDT",
    "USDC",
    "DAI",
    "FDUSD",
    "PYUSD",
    "USDE",
    "TUSD",
    "FRAX",
    "EURC",
    "IDRX",
    "Other",
  ];

  if (submitted) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[500px] bg-gradient-to-br from-emerald-950/95 to-teal-950/95 border-emerald-800/50 rounded-none">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CheckCircle2 className="w-16 h-16 text-emerald-400 mb-4" />
            <DialogTitle className="text-2xl font-bold text-white mb-2">
              You're on the list!
            </DialogTitle>
            <DialogDescription className="text-emerald-200 text-base">
              We'll reach out when early access opens. Check your inbox for confirmation.
            </DialogDescription>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] bg-gradient-to-br from-emerald-950/95 to-teal-950/95 border-emerald-800/50 rounded-none">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-white">
            Join the Waitlist
          </DialogTitle>
          <DialogDescription className="text-emerald-200">
            Get priority access, reduced fees, and exclusive perks for early believers.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-white">
              Email <span className="text-red-400">*</span>
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="bg-emerald-950/50 border-emerald-800/50 text-white placeholder:text-emerald-400/50"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="name" className="text-white">
              Name <span className="text-red-400">*</span>
            </Label>
            <Input
              id="name"
              type="text"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="bg-emerald-950/50 border-emerald-800/50 text-white placeholder:text-emerald-400/50"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="stablecoin" className="text-white">
              Favorite Stablecoin
            </Label>
            <Select value={stablecoinChoice} onValueChange={setStablecoinChoice}>
              <SelectTrigger className="bg-emerald-950/50 border-emerald-800/50 text-white">
                <SelectValue placeholder="Select a stablecoin" />
              </SelectTrigger>
              <SelectContent className="bg-emerald-950 border-emerald-800/50">
                {popularStablecoins.map((coin) => (
                  <SelectItem key={coin} value={coin} className="text-white hover:bg-emerald-900">
                    {coin}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="telegram" className="text-white">
              Telegram Handle
            </Label>
            <Input
              id="telegram"
              type="text"
              placeholder="@username"
              value={telegram}
              onChange={(e) => setTelegram(e.target.value)}
              className="bg-emerald-950/50 border-emerald-800/50 text-white placeholder:text-emerald-400/50"
            />
          </div>

          <Button
            type="submit"
            disabled={registerMutation.isPending || !email || !name}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-none border border-black"
          >
            {registerMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              "Sign Up for Early Access"
            )}
          </Button>

          {registerMutation.isError && (
            <p className="text-red-400 text-sm text-center">
              Something went wrong. Please try again.
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
