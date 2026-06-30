/**
 * Wire entry-point cards — AMAs and recorded interviews.
 *
 * "ama" status="upcoming"/"live"/"ended" → live Q&A; question button.
 * "interview" status="upcoming-recorded" → recorded long-form; notify-me button
 * instead of a question CTA because there is no live Q&A.
 */

export type WireInterviewCard = {
  id: string;
  kind: "ama" | "interview";
  guestHandle: string;
  guestName: string;
  guestRole?: string;
  topic: string;
  scheduledAt: string;
  status: "upcoming" | "live" | "ended" | "upcoming-recorded";
  /** Subject line used for the notify-me waitlist tag (kind=interview only). */
  notifyTopic?: string;
};

// Kept for backwards-compat with any older imports.
export type AmaCard = WireInterviewCard;

export const AMA_CARDS: WireInterviewCard[] = [
  {
    id: "interview-wei-zhou-coinsph",
    kind: "interview",
    guestHandle: "wei_zhou_coins",
    guestName: "Wei Zhou",
    guestRole: "CEO, Coins.ph",
    topic:
      "Inside Coins.ph: BSP licensing, PHPC scale-up, and what the Philippines learns next about regulated stablecoins.",
    scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    status: "upcoming-recorded",
    notifyTopic: "wei-zhou-coinsph",
  },
];
