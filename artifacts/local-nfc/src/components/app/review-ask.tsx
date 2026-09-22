import { useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { reviewUrl, type Card, type Merchant, type ReviewAsk } from "@/lib/data/types";
import { recordReviewAsk } from "@/lib/data/mutations";
import { brandFrom } from "@/lib/brand";
import { Button } from "./kit";

/* =============================================================================
   Inviting a customer to review a shop on Google.

   Nothing is offered in exchange — not a stamp, not a draw, not "help us and
   we'll help you". Incentivised reviews breach Google's policy and, in the EU,
   the Omnibus Directive, and the penalty lands on the shop. What we have
   instead is timing nobody else has: we know exactly who came back.

   Everyone eligible is asked, not only the customers we guess are happy;
   steering only the likely-positive to Google is review gating, which is
   against the same policy. If they decline, that is the end of it.
   ========================================================================== */

/** Long enough to feel like an answer was heard, short enough to ask again. */
const SNOOZE_DAYS = 90;

export type AskReason = "returned" | "rewarded" | "invited";

/**
 * Why this customer should be asked about this shop, or null for "don't".
 *
 * A second stamp means they came back of their own accord — the same signal a
 * review is a proxy for, and it arrives ten times more often than a full card.
 *
 * "invited" outranks everything except a refusal: the shop asked for this
 * customer specifically, either at the till or through "ask my regulars", and
 * a member of staff who just served someone knows more than a visit count.
 */
export function askReason(
  merchant: Merchant | undefined,
  card: Card | undefined,
  ask: ReviewAsk | undefined,
): AskReason | null {
  if (!merchant?.googlePlaceId || !card) return null;
  if (ask?.status === "tapped" || ask?.status === "never") return null;
  if (ask?.status === "invited") return "invited";
  if (ask?.snoozeUntil && new Date(ask.snoozeUntil).getTime() > Date.now()) return null;

  if (card.rewardsClaimed > 0) return "rewarded";
  if (card.lifetimeStamps >= 2) return "returned";
  return null;
}

/** The first shop worth asking about, so only ever one invitation is on screen. */
export function pickReviewAsk(
  merchants: Merchant[],
  cards: Card[],
  asks: ReviewAsk[],
): { merchant: Merchant; card: Card; reason: AskReason } | null {
  // Most recently stamped first: the freshest memory of the place.
  const ordered = [...cards].sort(
    (a, b) => new Date(b.lastStampAt ?? 0).getTime() - new Date(a.lastStampAt ?? 0).getTime(),
  );
  for (const card of ordered) {
    const merchant = merchants.find((m) => m.id === card.merchantId);
    const reason = askReason(merchant, card, asks.find((r) => r.merchantId === card.merchantId));
    if (reason) return { merchant: merchant!, card, reason };
  }
  return null;
}

export function ReviewAskCard({
  uid,
  merchant,
  card,
  reason,
  className,
}: {
  uid: string;
  merchant: Merchant;
  card: Card;
  reason: AskReason;
  className?: string;
}) {
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const logged = useRef(false);
  const brand = brandFrom(merchant.brandColor);
  const url = reviewUrl(merchant);

  // Record the invitation as shown, once, so the shop can see how many of its
  // customers were asked — never how many actually reviewed, which Google
  // does not tell us and is not ours to police.
  useEffect(() => {
    if (logged.current) return;
    logged.current = true;
    void recordReviewAsk(uid, merchant.id, "asked").catch(() => {
      /* offline: it will be recorded the next time this is shown */
    });
  }, [uid, merchant.id]);

  if (gone) return null;

  const answer = async (status: ReviewAsk["status"], snoozeDays = 0) => {
    setBusy(true);
    try {
      await recordReviewAsk(uid, merchant.id, status, snoozeDays);
    } finally {
      setGone(true);
    }
  };

  return (
    <section
      className={`card-surface overflow-hidden ${className ?? ""}`}
      aria-labelledby="review-ask-heading"
      data-testid="review-ask"
    >
      <div className="flex items-start gap-3 p-4">
        <span
          aria-hidden="true"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full"
          style={{ backgroundColor: brand.soft, color: brand.ink }}
        >
          <Star size={17} />
        </span>
        <div className="min-w-0">
          <h2 id="review-ask-heading" className="text-[15px] font-semibold leading-snug">
            {reason === "rewarded"
              ? `Enjoying ${merchant.rewardText}?`
              : reason === "invited"
                ? `${merchant.name} would love a review`
                : `You’ve been back to ${merchant.name}`}
          </h2>
          <p className="mt-1 text-[14px] leading-[1.5] text-ink-2">
            {reason === "rewarded"
              ? `A word on Google helps ${merchant.name} more than you'd think — it's how the next customer finds them.`
              : reason === "invited"
                ? "They asked if you'd say a word on Google. Only if you feel like it — nothing changes either way."
                : "A review on Google is how the next customer finds a place like this. It takes a minute."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-rule px-4 py-3">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void answer("tapped")}
          className="inline-flex h-11 items-center gap-2 rounded-[10px] px-4 text-[14px] font-semibold"
          style={{ backgroundColor: brand.base, color: brand.on }}
          data-testid="btn-review-go"
        >
          <Star size={15} aria-hidden="true" />
          Review on Google
        </a>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void answer("later", SNOOZE_DAYS)}
          data-testid="btn-review-later"
        >
          Not now
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void answer("never")}
          className="text-muted-foreground"
          data-testid="btn-review-never"
        >
          Don’t ask again
        </Button>
      </div>
    </section>
  );
}
