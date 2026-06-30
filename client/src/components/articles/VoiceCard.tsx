import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { TIER_COLORS, type VoiceTier } from "@/data/voices";

/** Avatar with graceful fallback: image → letter monogram if it fails to load. */
function VoiceAvatar({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="w-10 h-10 rounded-full bg-gray-200 border border-black flex items-center justify-center text-xs font-bold flex-shrink-0">
        {name?.[0] ?? "?"}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-full border border-black flex-shrink-0 object-cover bg-gray-100"
      loading="lazy"
    />
  );
}

export type VoiceCardData = {
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  text: string;
  permalink: string;
  createdAt?: string;
  tier?: string;
  metrics?: {
    likes?: number;
    retweets?: number;
    replies?: number;
  };
  // Profile-only card (always-on voice with no recent post). Renders the
  // role/bio + a "view profile" link instead of post text + metrics.
  profileOnly?: boolean;
};

function formatTimeAgo(iso?: string): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "";
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function fmtCount(n?: number): string {
  if (!n || n <= 0) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

/**
 * Voice post card. Mirrors the editorial language of the article cards on the
 * Wire (hard border, black/green accents) so a feed can mix articles + voices
 * without the eye losing its rhythm.
 */
export function VoiceCard({ voice, dense = false }: { voice: VoiceCardData; dense?: boolean }) {
  const tier = (voice.tier as VoiceTier) ?? "issuer";
  const colors = TIER_COLORS[tier] ?? TIER_COLORS.issuer;
  // Fall back to unavatar.io (resolves an X handle → profile pic, no API key)
  // when the live/curated avatar is missing, so every card shows a real photo.
  const avatarSrc =
    voice.avatarUrl || (voice.handle ? `https://unavatar.io/x/${encodeURIComponent(voice.handle)}` : null);

  return (
    <a
      href={voice.permalink}
      target="_blank"
      rel="noopener noreferrer"
      className="group block bg-white border border-black p-5 transition-transform sm:hover:translate-x-[-3px] sm:hover:translate-y-[-3px] sm:hover:shadow-[8px_8px_0_0_rgba(0,0,0,1)] h-full"
    >
      <div className="flex items-start gap-3 mb-3">
        <VoiceAvatar src={avatarSrc} name={voice.displayName} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold truncate">{voice.displayName}</span>
            <ExternalLink className="w-3 h-3 text-gray-400 group-hover:text-black transition flex-shrink-0" />
          </div>
          <div className="text-xs text-gray-500 font-mono truncate">@{voice.handle}</div>
        </div>
        <span className={`px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase flex-shrink-0 ${colors.bg} ${colors.text}`}>
          {colors.label}
        </span>
      </div>

      <p className={`text-sm text-gray-900 leading-relaxed ${dense ? "line-clamp-4" : "line-clamp-6"}`}>
        {voice.text}
      </p>

      {voice.profileOnly ? (
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100 text-[11px] text-gray-500">
          <span className="uppercase tracking-wider">Profile</span>
          <span className="uppercase tracking-wider font-bold text-black group-hover:text-[#00D26A] transition">
            View on X
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100 text-[11px] text-gray-500">
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums">{fmtCount(voice.metrics?.likes)} likes</span>
            <span className="font-mono tabular-nums">{fmtCount(voice.metrics?.retweets)} reposts</span>
            <span className="font-mono tabular-nums">{fmtCount(voice.metrics?.replies)} replies</span>
          </div>
          <span className="uppercase tracking-wider">{formatTimeAgo(voice.createdAt)}</span>
        </div>
      )}
    </a>
  );
}
