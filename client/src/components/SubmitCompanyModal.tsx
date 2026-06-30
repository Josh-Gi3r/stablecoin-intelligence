/**
 * Submit Company Modal
 * --------------------------------------------------------------------------
 * "Add your company" CTA on /fx-directory. Captures the metadata that
 * appears on a directory tile + hover popover. No logo upload — the website
 * URL is captured and the Logo component (favicons.s2.googleusercontent →
 * unavatar fallback) renders it at display time.
 *
 * Section list mirrors SECTION_ORDER in FxDirectory.tsx so a submitter
 * picks the same buckets we already render. Sub-category is free-text —
 * easier to normalise on review than to maintain a 30+ option dropdown
 * that has to stay in lockstep with the directory data.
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

const SECTIONS = [
  "Consumer Applications", "Corporate Applications", "Wallets", "On/Off-Ramps",
  "Orchestration", "Liquidity", "Protocol Layer", "Fiat Connectivity",
  "Compliance & Data", "Media & Publications",
];

const STAGES = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Public", "Bootstrapped", "Other"];

export function SubmitCompanyModal({ open, onOpenChange }: Props) {
  const [form, setForm] = useState({
    name:           "",
    website:        "",
    section:        "",
    category:       "",
    tagline:        "",
    description:    "",
    stage:          "",
    funding:        "",
    chains:         "",
    currencies:     "",
    investors:      "",
    founded:        "",
    twitter:        "",
    linkedin:       "",
    submitterEmail: "",
    submitterName:  "",
  });
  const [submitted, setSubmitted] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const submitMutation = trpc.submissions.submitCompany.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      setTimeout(() => {
        setForm({
          name: "", website: "", section: "", category: "", tagline: "", description: "",
          stage: "", funding: "", chains: "", currencies: "", investors: "", founded: "",
          twitter: "", linkedin: "", submitterEmail: "", submitterName: "",
        });
        setSubmitted(false);
        onOpenChange(false);
      }, 3500);
    },
  });

  const valid = form.name.trim() && /^https?:\/\//i.test(form.website) && form.section.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    submitMutation.mutate({
      name:           form.name.trim(),
      website:        form.website.trim(),
      section:        form.section,
      category:       form.category.trim() || undefined,
      tagline:        form.tagline.trim() || undefined,
      description:    form.description.trim() || undefined,
      stage:          form.stage || undefined,
      funding:        form.funding.trim() || undefined,
      chains:         form.chains.trim() || undefined,
      currencies:     form.currencies.trim() || undefined,
      investors:      form.investors.trim() || undefined,
      founded:        form.founded.trim() || undefined,
      twitter:        form.twitter.trim() || undefined,
      linkedin:       form.linkedin.trim() || undefined,
      submitterEmail: form.submitterEmail.trim() || undefined,
      submitterName:  form.submitterName.trim() || undefined,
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
              Your company is in our review queue. We'll fact-check the basics and add it to the directory if it fits the scope. If you provided an email we'll ping you when it's live.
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
            Add your company
          </DialogTitle>
          <DialogDescription className="text-gray-600">
            Submit a company building in the stablecoin ecosystem. We'll review and add it to the directory. The more detail you provide the faster the review.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 mt-2">
          {/* Required block */}
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-black text-xs font-bold uppercase tracking-wide">
              Company name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="name" placeholder="Example Inc." value={form.name}
              onChange={set("name")} required maxLength={120}
              className="rounded-none border-black"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="website" className="text-black text-xs font-bold uppercase tracking-wide">
              Website <span className="text-red-500">*</span>
              <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">— logo is auto-fetched from here</span>
            </Label>
            <Input
              id="website" type="url" placeholder="https://yourcompany.com" value={form.website}
              onChange={set("website")} required
              className="rounded-none border-black"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-black text-xs font-bold uppercase tracking-wide">
                Section <span className="text-red-500">*</span>
              </Label>
              <Select value={form.section} onValueChange={v => setForm(p => ({ ...p, section: v }))}>
                <SelectTrigger className="rounded-none border-black"><SelectValue placeholder="Pick one" /></SelectTrigger>
                <SelectContent className="rounded-none border-black">
                  {SECTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="category" className="text-black text-xs font-bold uppercase tracking-wide">
                Sub-category <span className="text-gray-500 font-normal normal-case tracking-normal ml-1">(optional)</span>
              </Label>
              <Input
                id="category" placeholder="e.g. Licensed On/Off-Ramp" value={form.category}
                onChange={set("category")} maxLength={80}
                className="rounded-none border-black"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tagline" className="text-black text-xs font-bold uppercase tracking-wide">
              Tagline <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">(one line — what you do)</span>
            </Label>
            <Input
              id="tagline" placeholder="Global on/off-ramp as a service" value={form.tagline}
              onChange={set("tagline")} maxLength={200}
              className="rounded-none border-black"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-black text-xs font-bold uppercase tracking-wide">Description</Label>
            <Textarea
              id="description" rows={3}
              placeholder="2-3 sentences on what your company does and who you serve."
              value={form.description}
              onChange={set("description")} maxLength={2000}
              className="rounded-none border-black text-sm"
            />
          </div>

          {/* Company detail */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-black text-xs font-bold uppercase tracking-wide">Stage</Label>
              <Select value={form.stage} onValueChange={v => setForm(p => ({ ...p, stage: v }))}>
                <SelectTrigger className="rounded-none border-black"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent className="rounded-none border-black">
                  {STAGES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="funding" className="text-black text-xs font-bold uppercase tracking-wide">Funding raised</Label>
              <Input
                id="funding" placeholder="$15M" value={form.funding}
                onChange={set("funding")} maxLength={200}
                className="rounded-none border-black"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="founded" className="text-black text-xs font-bold uppercase tracking-wide">Founded</Label>
              <Input
                id="founded" placeholder="2022" value={form.founded}
                onChange={set("founded")} maxLength={40}
                className="rounded-none border-black"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="chains" className="text-black text-xs font-bold uppercase tracking-wide">
              Chains supported <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">(comma-separated)</span>
            </Label>
            <Input
              id="chains" placeholder="Ethereum, Base, Polygon, Solana" value={form.chains}
              onChange={set("chains")} maxLength={500}
              className="rounded-none border-black"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="currencies" className="text-black text-xs font-bold uppercase tracking-wide">
              Currencies / stablecoins supported <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">(comma-separated)</span>
            </Label>
            <Input
              id="currencies" placeholder="USD, EUR, USDC, USDT" value={form.currencies}
              onChange={set("currencies")} maxLength={500}
              className="rounded-none border-black"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="investors" className="text-black text-xs font-bold uppercase tracking-wide">
              Investors <span className="text-gray-500 font-normal normal-case tracking-normal ml-2">(comma-separated)</span>
            </Label>
            <Input
              id="investors" placeholder="a16z, Paradigm, …" value={form.investors}
              onChange={set("investors")} maxLength={500}
              className="rounded-none border-black"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          </div>

          {/* Submitter — optional */}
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
