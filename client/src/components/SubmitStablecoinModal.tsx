/**
 * Submit Stablecoin Modal
 * --------------------------------------------------------------------------
 * "Add your stablecoin" CTA on /stablecoins. Captures the metadata we use
 * to track a coin (ticker, name, website, contracts, links) plus optional
 * submitter contact for follow-up.
 *
 * Logo: no upload. We capture the website URL and the Logo component
 * resolves a favicon at render time (google s2 → unavatar fallback).
 *
 * Style: brutalist white card to match the Stablecoin Intelligence page chrome — not the
 * emerald gradient of EarlyAccessModal.
 */
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Loader2, CheckCircle2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const BACKING_TYPES = [
  { value: "fiat",        label: "Fiat-backed (USD, EUR, etc)" },
  { value: "crypto",      label: "Crypto-backed (ETH, BTC, etc)" },
  { value: "commodity",   label: "Commodity-backed (gold, etc)" },
  { value: "algorithmic", label: "Algorithmic" },
  { value: "hybrid",      label: "Hybrid" },
];

export function SubmitStablecoinModal({ open, onOpenChange }: Props) {
  const [form, setForm] = useState({
    ticker:            "",
    name:              "",
    website:           "",
    issuer:            "",
    backingType:       "",
    peggedTo:          "",
    chains:            "",
    contractAddresses: "",
    coingeckoId:       "",
    twitter:           "",
    linkedin:          "",
    telegram:          "",
    description:       "",
    submitterEmail:    "",
    submitterName:     "",
  });
  const [submitted, setSubmitted] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const submitMutation = trpc.submissions.submitStablecoin.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      setTimeout(() => {
        setForm({
          ticker: "", name: "", website: "", issuer: "", backingType: "", peggedTo: "",
          chains: "", contractAddresses: "", coingeckoId: "", twitter: "", linkedin: "",
          telegram: "", description: "", submitterEmail: "", submitterName: "",
        });
        setSubmitted(false);
        onOpenChange(false);
      }, 3500);
    },
  });

  const valid = form.ticker.trim() && form.name.trim() && /^https?:\/\//i.test(form.website);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    submitMutation.mutate({
      ticker:            form.ticker.trim().toUpperCase(),
      name:              form.name.trim(),
      website:           form.website.trim(),
      issuer:            form.issuer.trim() || undefined,
      backingType:       (form.backingType as any) || undefined,
      peggedTo:          form.peggedTo.trim() || undefined,
      chains:            form.chains.trim() || undefined,
      contractAddresses: form.contractAddresses.trim() || undefined,
      coingeckoId:       form.coingeckoId.trim() || undefined,
      twitter:           form.twitter.trim() || undefined,
      linkedin:          form.linkedin.trim() || undefined,
      telegram:          form.telegram.trim() || undefined,
      description:       form.description.trim() || undefined,
      submitterEmail:    form.submitterEmail.trim() || undefined,
      submitterName:     form.submitterName.trim() || undefined,
    });
  };

  if (submitted) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[520px] bg-white border-2 border-black rounded-none">
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <CheckCircle2 className="w-14 h-14 text-[#00D26A] mb-3" />
            <DialogTitle className="text-xl font-bold text-black mb-2 uppercase tracking-wider">
              Thanks — we've got it
            </DialogTitle>
            <DialogDescription className="text-gray-600 text-sm max-w-[380px]">
              Your stablecoin is in our review queue. We'll verify the contracts and add it to the directory if it checks out. If you provided an email we'll ping you when it's live.
            </DialogDescription>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto bg-white border-2 border-black rounded-none">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-black tracking-tight">
            Add your stablecoin
          </DialogTitle>
          <DialogDescription className="text-gray-600">
            Submit the details so we can track your coin. We verify contracts before listing. The more you fill in, the faster we can review.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 mt-2">
          {/* Required block */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label htmlFor="ticker" className="text-black text-xs font-bold uppercase tracking-wide">
                Ticker <span className="text-red-500">*</span>
              </Label>
              <Input
                id="ticker" placeholder="USDX" value={form.ticker}
                onChange={set("ticker")} required maxLength={40}
                className="rounded-none border-black uppercase"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name" className="text-black text-xs font-bold uppercase tracking-wide">
                Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="name" placeholder="Example USD" value={form.name}
                onChange={set("name")} required maxLength={120}
                className="rounded-none border-black"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="website" className="text-black text-xs font-bold uppercase tracking-wide">
              Website <span className="text-red-500">*</span>
              <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">— logo is auto-fetched from here</span>
            </Label>
            <Input
              id="website" type="url" placeholder="https://yourstablecoin.com" value={form.website}
              onChange={set("website")} required
              className="rounded-none border-black"
            />
          </div>

          {/* Backing + Pegged + Issuer */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-black text-xs font-bold uppercase tracking-wide">Backing</Label>
              <Select value={form.backingType} onValueChange={v => setForm(p => ({ ...p, backingType: v }))}>
                <SelectTrigger className="rounded-none border-black"><SelectValue placeholder="Type" /></SelectTrigger>
                <SelectContent className="rounded-none border-black">
                  {BACKING_TYPES.map(b => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="peggedTo" className="text-black text-xs font-bold uppercase tracking-wide">Pegged to</Label>
              <Input
                id="peggedTo" placeholder="USD" value={form.peggedTo}
                onChange={set("peggedTo")} maxLength={40}
                className="rounded-none border-black"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="issuer" className="text-black text-xs font-bold uppercase tracking-wide">Issuer</Label>
              <Input
                id="issuer" placeholder="Example Labs" value={form.issuer}
                onChange={set("issuer")} maxLength={120}
                className="rounded-none border-black"
              />
            </div>
          </div>

          {/* Chains + Contracts */}
          <div className="space-y-1.5">
            <Label htmlFor="chains" className="text-black text-xs font-bold uppercase tracking-wide">
              Chains <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">(comma-separated)</span>
            </Label>
            <Input
              id="chains" placeholder="Ethereum, Base, Arbitrum" value={form.chains}
              onChange={set("chains")} maxLength={500}
              className="rounded-none border-black"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contractAddresses" className="text-black text-xs font-bold uppercase tracking-wide">
              Contract addresses <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">(one per chain — required for live tracking)</span>
            </Label>
            <Textarea
              id="contractAddresses" rows={3}
              placeholder="Ethereum: 0x...&#10;Base: 0x..."
              value={form.contractAddresses}
              onChange={set("contractAddresses")} maxLength={2000}
              className="rounded-none border-black font-mono text-xs"
            />
          </div>

          {/* Optional metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="coingeckoId" className="text-black text-xs font-bold uppercase tracking-wide">
                CoinGecko ID <span className="text-gray-500 font-normal normal-case tracking-normal ml-1">(if listed)</span>
              </Label>
              <Input
                id="coingeckoId" placeholder="example-usd" value={form.coingeckoId}
                onChange={set("coingeckoId")} maxLength={120}
                className="rounded-none border-black font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="twitter" className="text-black text-xs font-bold uppercase tracking-wide">X / Twitter</Label>
              <Input
                id="twitter" placeholder="https://x.com/yourhandle" value={form.twitter}
                onChange={set("twitter")} maxLength={200}
                className="rounded-none border-black"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="linkedin" className="text-black text-xs font-bold uppercase tracking-wide">LinkedIn</Label>
              <Input
                id="linkedin" placeholder="https://linkedin.com/company/..." value={form.linkedin}
                onChange={set("linkedin")} maxLength={200}
                className="rounded-none border-black"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="telegram" className="text-black text-xs font-bold uppercase tracking-wide">Telegram</Label>
              <Input
                id="telegram" placeholder="https://t.me/yourhandle" value={form.telegram}
                onChange={set("telegram")} maxLength={200}
                className="rounded-none border-black"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-black text-xs font-bold uppercase tracking-wide">Description</Label>
            <Textarea
              id="description" rows={3}
              placeholder="A short description of the project, its peg mechanism, and what makes it different."
              value={form.description}
              onChange={set("description")} maxLength={2000}
              className="rounded-none border-black text-sm"
            />
          </div>

          {/* Submitter — optional, for follow-up */}
          <div className="border-t border-gray-200 pt-3 mt-2">
            <div className="text-[10px] uppercase tracking-widest text-gray-500 font-bold mb-2">
              About you — optional, so we can follow up
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="submitterName" className="text-black text-xs font-bold uppercase tracking-wide">Your name</Label>
                <Input
                  id="submitterName" value={form.submitterName}
                  onChange={set("submitterName")} maxLength={120}
                  className="rounded-none border-black"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="submitterEmail" className="text-black text-xs font-bold uppercase tracking-wide">Your email</Label>
                <Input
                  id="submitterEmail" type="email" placeholder="you@example.com" value={form.submitterEmail}
                  onChange={set("submitterEmail")} maxLength={200}
                  className="rounded-none border-black"
                />
              </div>
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitMutation.isPending || !valid}
            className="w-full bg-black text-white hover:bg-gray-800 font-bold uppercase tracking-widest rounded-none border-2 border-black h-11 mt-3"
          >
            {submitMutation.isPending ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Submitting…</>
            ) : (
              "Submit for review"
            )}
          </Button>

          {submitMutation.isError && (
            <p className="text-red-500 text-xs text-center font-mono">
              Something broke — try again, or email us at hello@example.com.
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
