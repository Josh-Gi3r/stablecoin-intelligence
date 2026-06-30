import { useState } from "react";
import { Mic, Calendar, Film } from "lucide-react";
import type { WireInterviewCard } from "@/data/amaCards";
import { getVoiceByHandle } from "@/data/voices";
import { InterviewNotifyModal } from "@/components/InterviewNotifyModal";

export function AMACard({ ama }: { ama: WireInterviewCard }) {
  const [notifyOpen, setNotifyOpen] = useState(false);
  const when = new Date(ama.scheduledAt);
  const voice = getVoiceByHandle(ama.guestHandle);
  const formatted = when.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

  const isRecorded = ama.kind === "interview" || ama.status === "upcoming-recorded";
  const eyebrowLabel = isRecorded ? "INTERVIEW" : "AMA";
  const statusLabel = isRecorded ? "UPCOMING" : ama.status.toUpperCase();
  const headline = isRecorded
    ? `Recorded interview with ${ama.guestName}`
    : `AMA with @${ama.guestHandle}`;
  const role = ama.guestRole ?? (voice ? voice.role : null);

  return (
    <>
      <article className="border-2 border-black bg-black text-white p-5 shadow-[4px_4px_0_0_rgba(0,0,0,1)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            {isRecorded ? (
              <Film className="h-4 w-4 text-[#00D26A]" />
            ) : (
              <Mic className="h-4 w-4 text-[#00D26A]" />
            )}
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#00D26A]">
              {eyebrowLabel}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest bg-[#00D26A] text-black px-2 py-0.5">
              {statusLabel}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-white/70">
            <Calendar className="h-3 w-3" />
            {formatted}
          </div>
        </div>
        <h3 className="text-lg font-bold leading-snug mb-2">{headline}</h3>
        {(role || voice) && (
          <p className="text-sm text-white/70 mb-3">
            {ama.guestName}
            {role ? `, ${role}` : ""}
          </p>
        )}
        <p className="text-sm leading-relaxed mb-4">{ama.topic}</p>

        {isRecorded ? (
          <button
            type="button"
            onClick={() => setNotifyOpen(true)}
            className="inline-flex items-center gap-2 border-2 border-[#00D26A] bg-[#00D26A] text-black px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-transparent hover:text-[#00D26A] transition"
          >
            Notify me when it launches
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 border-2 border-white px-3 py-2 text-xs font-bold uppercase tracking-wide cursor-not-allowed opacity-70"
          >
            Submit a question (coming with auth)
          </button>
        )}
      </article>

      {isRecorded && (
        <InterviewNotifyModal
          open={notifyOpen}
          onOpenChange={setNotifyOpen}
          topic={ama.notifyTopic || ama.id}
          title={`Notify me when ${ama.guestName}'s interview drops`}
          subtitle={ama.topic}
        />
      )}
    </>
  );
}
