import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Gift, QrCode, Stamp, Store } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchant, useMyCards, useOffers, useReviewAsks } from "@/lib/data/hooks";
import { isLive } from "@/lib/data/types";
import { brandFrom } from "@/lib/brand";
import { useWakeLock } from "@/lib/use-wake-lock";
import { Button, EmptyState, SectionHeading, buttonClass } from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";
import { OfferCard } from "@/components/app/business-card";
import { ReviewAskCard, askReason } from "@/components/app/review-ask";

/* =============================================================================
   The establishment card — one shop's card, in that shop's colours.

   Until Wallet passes land (P6) this IS the card, and it is also the artwork
   those passes will carry. It shows the stamps, the terms and the shop's
   offers; the scan code itself lives on /code alone, so there is only ever one
   copy of it in the app. The screen is kept awake, and when staff scan the
   customer the stamp lands here live (onSnapshot) and animates in.
   ========================================================================== */

const rtf = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });

function ago(iso: string): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, secs] of steps) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
  }
  return "just now";
}

export default function CardPage() {
  const { merchantId } = useParams<{ merchantId: string }>();
  const { uid, currentUser, openLogin, isLoadingUser } = useAuth();
  const { data: merchant, loading } = useMerchant(merchantId);
  const { data: cards, loading: cardsLoading } = useMyCards(uid);
  const { data: allOffers } = useOffers(merchantId);
  const { data: reviewAsks } = useReviewAsks(uid);

  const card = cards.find((c) => c.merchantId === merchantId);
  useWakeLock(!!card);

  // A stamp arriving while the card is on screen is the whole point of the
  // product: animate it, and say so.
  const prevStamps = useRef<number | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const [landed, setLanded] = useState<"stamp" | "reward" | null>(null);
  useEffect(() => {
    if (!card) return;
    const prev = prevStamps.current;
    prevStamps.current = card.stamps;
    if (prev === null) return;
    if (card.stamps > prev) {
      setCelebrate((n) => n + 1);
      setLanded("stamp");
    } else if (card.stamps < prev && card.rewardsClaimed > 0) {
      setLanded("reward");
    }
  }, [card]);
  useEffect(() => {
    if (!landed) return;
    const t = window.setTimeout(() => setLanded(null), 4000);
    return () => window.clearTimeout(t);
  }, [landed]);

  if (loading || isLoadingUser || (uid && cardsLoading)) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-10" aria-busy="true">
        <div className="h-64 rounded-[var(--radius)] bg-surface-2" />
        <div className="mt-4 h-72 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Loading your card…</span>
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16">
        <EmptyState
          icon={<Store size={18} aria-hidden="true" />}
          title="That shop isn’t on the network"
          titleAs="h1"
          body="It may have left LocalNFC. Your other cards are unaffected."
          action={
            <Link href="/profile" className={buttonClass("primary", "sm")}>
              My cards
            </Link>
          }
        />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16">
        <EmptyState
          icon={<Stamp size={18} aria-hidden="true" />}
          title={`Your card at ${merchant.name}`}
          titleAs="h1"
          body="Sign in to see your stamps and the code staff scan."
          action={<Button onClick={() => openLogin()}>Sign in</Button>}
        />
      </div>
    );
  }

  if (!card) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16">
        <EmptyState
          icon={<Stamp size={18} aria-hidden="true" />}
          title={`No card at ${merchant.name} yet`}
          titleAs="h1"
          body={`${merchant.stampGoal} stamps there earns ${merchant.rewardText}.`}
          action={
            <Link
              href={`/j/${merchant.joinSlug}?t=app`}
              className={buttonClass("primary", "sm")}
            >
              Get this card
            </Link>
          }
        />
      </div>
    );
  }

  const brand = brandFrom(merchant.brandColor);
  const offers = allOffers.filter((o) => isLive(o));
  const complete = card.stamps >= merchant.stampGoal;
  const cooldownMs = merchant.stampCooldownMinutes * 60_000;
  const nextEligible =
    card.lastStampAt && cooldownMs > 0
      ? new Date(new Date(card.lastStampAt).getTime() + cooldownMs)
      : null;
  const waiting = nextEligible && nextEligible.getTime() > Date.now() && !complete;

  return (
    <div className="mx-auto max-w-[480px] px-4 pb-12 pt-5">
      <Link href="/profile" className={buttonClass("ghost", "sm", "-ml-2")}>
        <ArrowLeft size={15} aria-hidden="true" />
        My cards
      </Link>

      <h1 className="sr-only">Your card at {merchant.name}</h1>

      <div className="relative mt-3">
        <StampCard
          key={celebrate}
          points={card.stamps}
          goal={merchant.stampGoal}
          companyName={merchant.name}
          rewardsClaimed={card.rewardsClaimed}
          brand={brand}
          logo={merchant.logo}
          celebrate={celebrate > 0}
        />

        <AnimatePresence>
          {landed && (
            <motion.p
              role="status"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute inset-x-0 -bottom-4 mx-auto flex w-fit items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-[13px] font-semibold text-background shadow-raised"
              data-testid="stamp-landed"
            >
              {landed === "stamp" ? (
                <>
                  <Check size={14} strokeWidth={3} aria-hidden="true" /> Stamp added
                </>
              ) : (
                <>
                  <Gift size={14} aria-hidden="true" /> Enjoy — new card started
                </>
              )}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* The code itself lives on one screen only — /code — so there is never
          a stale second copy to show by mistake. */}
      <Link
        href="/code"
        className={buttonClass("primary", "md", "mt-8 w-full")}
        data-testid="link-my-code"
      >
        <QrCode size={17} aria-hidden="true" />
        {complete
          ? `Show my code to claim ${merchant.rewardText}`
          : card.stamps === 0
            ? "Show my code for the first stamp"
            : "Show my code at the till"}
      </Link>

      {/* ------------------------------------------------------------ the facts */}
      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border border-rule bg-rule text-[14px]">
        <Fact
          label={waiting ? "Next stamp" : "Last stamp"}
          value={
            waiting
              ? nextEligible!.toLocaleString("en-GB", {
                  weekday: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : card.lastStampAt
                ? ago(card.lastStampAt)
                : "Not yet"
          }
        />
        <Fact label="Reward" value={merchant.rewardText} />
        <Fact label="Stamps, all time" value={String(card.lifetimeStamps)} />
        <Fact
          label="Member since"
          value={
            card.joinedAt
              ? new Date(card.joinedAt).toLocaleDateString("en-GB", {
                  month: "short",
                  year: "numeric",
                })
              : "—"
          }
        />
      </dl>

      {(() => {
        const reason = askReason(
          merchant,
          card,
          reviewAsks.find((r) => r.merchantId === merchant.id),
        );
        return reason && uid ? (
          <ReviewAskCard
            uid={uid}
            merchant={merchant}
            card={card}
            reason={reason}
            className="mt-8"
          />
        ) : null;
      })()}

      {offers.length > 0 && (
        <section className="mt-10">
          <SectionHeading title={`Offers at ${merchant.name}`} count={offers.length} />
          <div className="mt-3 flex flex-col gap-3">
            {offers.map((o) => (
              <OfferCard key={o.id} offer={o} />
            ))}
          </div>
        </section>
      )}

      <Link
        href={`/company/${merchant.id}`}
        className={buttonClass("secondary", "md", "mt-8 w-full")}
      >
        <Store size={16} aria-hidden="true" />
        About {merchant.name}
      </Link>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 font-semibold leading-snug">{value}</dd>
    </div>
  );
}
