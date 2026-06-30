import { useEffect, useState } from "react";
import { BarChart3, Check } from "lucide-react";
import type { Poll } from "@/data/polls";

const STORAGE_KEY = "stablecoinintel:poll-votes";

function readVotes(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function writeVote(pollId: string, optionId: string) {
  const all = readVotes();
  all[pollId] = optionId;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export function PollCard({ poll }: { poll: Poll }) {
  const [voted, setVoted] = useState<string | null>(null);
  const [optimisticCounts, setOptimisticCounts] = useState(
    poll.options.reduce<Record<string, number>>((acc, o) => {
      acc[o.id] = o.voteCount;
      return acc;
    }, {})
  );

  useEffect(() => {
    const votes = readVotes();
    if (votes[poll.id]) setVoted(votes[poll.id]);
  }, [poll.id]);

  const total = Object.values(optimisticCounts).reduce((s, n) => s + n, 0);
  const expiresAt = new Date(poll.expiresAt);
  const expired = expiresAt.getTime() < Date.now();

  const handleVote = (optionId: string) => {
    if (voted || expired) return;
    setVoted(optionId);
    setOptimisticCounts((prev) => ({ ...prev, [optionId]: (prev[optionId] ?? 0) + 1 }));
    writeVote(poll.id, optionId);
  };

  return (
    <article className="border-2 border-black bg-white p-5 shadow-[4px_4px_0_0_rgba(0,0,0,1)]">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#00D26A]" />
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-700">
            Poll
          </span>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-gray-500">
          {expired ? "Closed" : `${total} votes`}
        </span>
      </div>
      <h3 className="text-lg font-bold leading-snug mb-4">{poll.question}</h3>
      <div className="space-y-2">
        {poll.options.map((opt) => {
          const count = optimisticCounts[opt.id] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const isPicked = voted === opt.id;
          const showResults = !!voted || expired;
          return (
            <button
              key={opt.id}
              onClick={() => handleVote(opt.id)}
              disabled={showResults}
              className={`relative w-full text-left border-2 px-3 py-2 transition ${
                isPicked
                  ? "border-[#00D26A] bg-[#00D26A]/10"
                  : showResults
                  ? "border-black bg-white cursor-default"
                  : "border-black bg-white hover:bg-gray-50 cursor-pointer"
              }`}
            >
              {showResults && (
                <div
                  className={`absolute inset-y-0 left-0 ${
                    isPicked ? "bg-[#00D26A]/20" : "bg-gray-100"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium">
                  {isPicked && <Check className="h-4 w-4 text-[#00D26A] flex-shrink-0" />}
                  <span>{opt.label}</span>
                </div>
                {showResults && (
                  <span className="text-xs font-mono tabular-nums text-gray-700 flex-shrink-0">
                    {pct}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
      {!voted && !expired && (
        <p className="mt-3 text-[11px] text-gray-500">
          Anonymous vote, persists in this browser. Sign-in voting comes with auth.
        </p>
      )}
    </article>
  );
}
