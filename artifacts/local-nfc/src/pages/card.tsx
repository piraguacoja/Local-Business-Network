import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Gift, Stamp, Store } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useAuth } from "@/lib/auth-context";
import { useMerchant, useMyCards, useOffers } from "@/lib/data/hooks";
import { isLive } from "@/lib/data/types";
import { brandFrom } from "@/lib/brand";
import { useWakeLock } from "@/lib/use-wake-lock";
import { Button, EmptyState, SectionHeading, buttonClass } from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";
import { OfferCard } from "@/components/app/business-card";

/* =============================================================================
   The establishment card — one shop's card, in that shop's colours.

   Until Wallet passes land (P6) this IS the card, and it is also the artwork
   those passes will carry. It is built for the moment at the counter:

   - The code is large and high-contrast, black on white regardless of the
     shop's colour, because a scanner in a dim shop cares about nothing else.
   - The screen is kept awake while it is open.
   - When staff scan it, the stamp lands here live (onSnapshot) and animates in.

   The code is the same on every card — the shop is identified by who scans,
   not by which card is held up. So showing the wrong shop's card still stamps
   the right one.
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

/** The token, split so it can be read aloud to staff typing it in. */
function grouped(token: string): string {
  return token.replace(/-/g, "").toUpperCase().match(/.{1,4}/g)?.join(" ") ?? token;
}

export default function CardPage() {
  const { merchantId } = useParams<{ merchantId: string }>();
  const { uid, profile, currentUser, openLogin, isLoadingUser } = useAuth();
  const { data: merchant, loading } = useMerchant(merchantId);
  const { data: cards, loading: cardsLoading } = useMyCards(uid);
  const { data: allOffers } = useOffers(merchantId);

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

      {/* ------------------------------------------------------------ the code */}
      <section
        className="mt-8 card-surface shadow-card overflow-hidden"
        aria-labelledby="code-heading"
      >
        <div className="px-5 pb-6 pt-5 text-center">
          <h2 id="code-heading" className="text-[15px] font-semibold">
            {complete
              ? `Show this to claim ${merchant.rewardText}`
              : card.stamps === 0
                ? "Show this at the till for your first stamp"
                : "Show this at the till"}
          </h2>
          <div
            className="mx-auto mt-4 w-fit rounded-[12px] bg-white p-4 ring-1 ring-rule"
            data-testid="identity-qr"
          >
            {/* Black on white, whatever the shop's colour: the scanner decides. */}
            <QRCodeSVG
              value={`localnfc:${profile!.identityToken}`}
              size={232}
              level="M"
              marginSize={0}
              bgColor="#FFFFFF"
              fgColor="#000000"
              title={`${currentUser.displayName}'s LocalNFC code`}
            />
          </div>
          <p className="mt-3 text-[13px] text-muted-foreground">
            Can’t scan? Read out{" "}
            <span className="whitespace-nowrap font-mono text-[12px] text-foreground tnum" data-testid="identity-text">
              {grouped(profile!.identityToken)}
            </span>
          </p>
        </div>
        <p className="border-t border-rule bg-surface-2 px-5 py-3 text-center text-[12px] text-muted-foreground">
          The same code works at every shop on the network. It can add stamps, never spend them.
        </p>
      </section>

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
