import { ArrowRight, MessageSquare, Star, Users } from "lucide-react";
import { Link } from "wouter";

const PIECES = [
  {
    icon: MessageSquare,
    title: "Profiles & comments",
    status: "Coming this week",
    statusColor: "bg-[#00D26A] text-black",
    description: "Sign in with X or email, comment on every entity page, build a public profile.",
  },
  {
    icon: Star,
    title: "Watchlists & alerts",
    status: "Coming this month",
    statusColor: "bg-orange-200 text-orange-900",
    description: "Pin stablecoins, get peg-deviation alerts, surface what you're tracking.",
  },
  {
    icon: Users,
    title: "Communities, calls, leaderboards",
    status: "Vote on what's next",
    statusColor: "bg-white border border-black text-black",
    description: "Topical groups, public predictions, best-caller leaderboards, AMAs.",
  },
];

export function CommunityBuildInPublic() {
  return (
    <section className="py-16 bg-black text-white border-t border-black">
      <div
        style={{
          maxWidth: "var(--page-max-width)",
          marginLeft: "auto",
          marginRight: "auto",
          paddingLeft: "var(--page-gutter-mobile)",
          paddingRight: "var(--page-gutter-mobile)",
        }}
      >
        <div className="max-w-3xl mb-10">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-[#00D26A] animate-pulse" />
            <span className="text-xs font-bold text-[#00D26A] uppercase tracking-widest">
              Building in public
            </span>
          </div>
          <h2 className="text-4xl sm:text-5xl font-bold leading-tight mb-4">
            We're building Stablecoin Intelligence <span className="text-[#00D26A]">in public.</span>
          </h2>
          <p className="text-lg text-gray-300 leading-relaxed">
            The community layer is rolling out piece by piece. You're early. Vote on what we build next,
            shape the platform, and earn day-one status when each surface ships.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
          {PIECES.map((piece) => {
            const Icon = piece.icon;
            return (
              <div key={piece.title} className="bg-white text-black border border-white p-6">
                <Icon className="w-8 h-8 mb-4" />
                <span className={`inline-block px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase mb-3 ${piece.statusColor}`}>
                  {piece.status}
                </span>
                <h3 className="text-xl font-bold mb-2">{piece.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{piece.description}</p>
              </div>
            );
          })}
        </div>

        <Link
          href="/community"
          className="inline-flex items-center gap-3 px-8 py-4 bg-[#00D26A] text-black font-bold text-lg uppercase tracking-wide border border-[#00D26A] hover:translate-x-[-4px] hover:translate-y-[-4px] hover:shadow-[8px_8px_0_0_rgba(255,255,255,1)] transition-transform"
        >
          Join the build <ArrowRight className="w-5 h-5" />
        </Link>
      </div>
    </section>
  );
}
