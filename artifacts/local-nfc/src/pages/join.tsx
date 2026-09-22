import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearch } from "wouter";
import { Check, Nfc, QrCode, Ticket } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchants, useMyCards, useOffers } from "@/lib/data/hooks";
import { joinMerchant } from "@/lib/data/functions";
import { isLive } from "@/lib/data/types";
import { brandFrom } from "@/lib/brand";
import { BizMark, Button, EmptyState, buttonClass } from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";

/* =============================================================================
   The join page — where the counter QR and the NFC tag land.

   /j/<joinSlug>?t=<terminal>   printed on the counter poster
   /nfc/<joinSlug>              an NFC tag (terminal recorded as "nfc")

   Signed out: the shop, its reward, and one button. Signed in: the card is
   taken automatically and the customer's code is on screen, ready for the till.

   Joining grants no stamp. This page is public — anyone holding a photo of the
   poster can open it — so the first stamp is issued by staff, like every other.
   ========================================================================== */

export default function JoinPage({ viaNfc = false }: { viaNfc?: boolean }) {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearch();
  const terminal = viaNfc ? "nfc" : new URLSearchParams(search).get("t");

  const { uid, profile, currentUser, openLogin, isLoadingUser } = useAuth();
  const { data: merchants, loading } = useMerchants();
  const { data: allOffers } = useOffers();
  const { data: cards } = useMyCards(uid);

  const merchant = useMemo(
    () => merchants.find((m) => m.joinSlug === slug || m.id === slug),
    [merchants, slug],
  );
  const card = merchant ? cards.find((c) => c.merchantId === merchant.id) : undefined;

  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [justJoined, setJustJoined] = useState(false);
  const attempted = useRef(false);

  const join = useCallback(
    (joinSlug: string) => {
      attempted.current = true;
      setJoinError(null);
      setJoining(true);
      joinMerchant(joinSlug, terminal)
        .then((r) => setJustJoined(r.newCard))
        .catch((err) =>
          setJoinError(
            (err as { message?: string }).message ?? "We couldn’t set up your card. Try again.",
          ),
        )
        .finally(() => setJoining(false));
    },
    [terminal],
  );

  // A registered customer who opens a shop's link wants that shop's card.
  useEffect(() => {
    if (!currentUser || !merchant || card || attempted.current) return;
    join(merchant.joinSlug);
  }, [currentUser, merchant, card, join]);

  if (loading || isLoadingUser) {
    return (
      <div className="mx-auto max-w-[440px] px-4 py-16" aria-busy="true">
        <div className="h-40 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Loading the shop…</span>
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16 sm:py-24">
        <EmptyState
          icon={<Nfc size={18} aria-hidden="true" />}
          title="That shop isn’t on the network"
          titleAs="h1"
          body="This code doesn’t belong to a business on LocalNFC yet. Ask the shop to check their setup."
          action={
            <Link href="/explore" className={buttonClass("primary", "sm")}>
              Browse businesses
            </Link>
          }
        />
      </div>
    );
  }

  const brand = brandFrom(merchant.brandColor);
  const offers = allOffers.filter((o) => o.merchantId === merchant.id && isLive(o));
  const stamps = card?.stamps ?? 0;

  return (
    <div className="mx-auto max-w-[520px] px-4 py-10 sm:py-14">
      <header className="text-center">
        <div
          className="mx-auto w-fit rounded-[14px] p-1.5"
          style={{ backgroundColor: brand.soft }}
        >
          <BizMark name={merchant.name} logo={merchant.logo} size={56} />
        </div>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {card ? "Your card at" : "Join the card at"}
        </p>
        <h1 className="font-display mt-1 text-[30px] font-extrabold leading-tight">
          {merchant.name}
        </h1>
        <p className="mt-2 text-[15px] leading-[1.55] text-ink-2">
          {merchant.stampGoal} stamps here earns {merchant.rewardText}.
        </p>
      </header>

      {justJoined && (
        <p
          role="status"
          className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold"
          style={{ backgroundColor: brand.soft, color: brand.ink }}
          data-testid="join-success"
        >
          <Check size={16} strokeWidth={3} aria-hidden="true" />
          You’re in. Your card is ready.
        </p>
      )}

      <div className="mt-8">
        <StampCard
          points={stamps}
          rewardsClaimed={card?.rewardsClaimed}
          goal={merchant.stampGoal}
          companyName={merchant.name}
        />
      </div>

      {currentUser && card && profile?.identityToken ? (
        <>
          <p className="mt-8 text-center text-[14px] font-semibold">
            {stamps === 0
              ? "Show your code at the till for your first stamp."
              : "Show your code to staff to collect today’s stamp."}
          </p>
          <Link
            href="/code"
            className={buttonClass("primary", "md", "mt-3 w-full")}
            data-testid="link-my-code"
          >
            <QrCode size={17} aria-hidden="true" />
            Show my QR card
          </Link>
          <Link
            href={`/card/${merchant.id}`}
            className={buttonClass("secondary", "md", "mt-2 w-full")}
            data-testid="btn-open-card"
          >
            Open my {merchant.name} card
          </Link>
        </>
      ) : currentUser ? (
        <div className="mt-6 rounded-[var(--radius)] border border-rule bg-surface-2 p-5 text-center">
          {joinError ? (
            <>
              <p role="alert" className="text-[14px] font-semibold text-destructive">
                {joinError}
              </p>
              <Button onClick={() => join(merchant.joinSlug)} className="mt-3 w-full">
                Try again
              </Button>
            </>
          ) : (
            <p className="text-[14px] text-ink-2" aria-busy={joining}>
              Setting up your card…
            </p>
          )}
        </div>
      ) : (
        <div className="mt-6 rounded-[var(--radius)] border border-dashed border-rule-strong bg-surface-2 p-5 text-center">
          <p className="text-[15px] font-semibold">One card for every shop on the network</p>
          <p className="mt-1.5 text-[14px] leading-[1.55] text-ink-2">
            Register with Google or your email — no password. Staff scan your card at the till and
            the stamps are yours.
          </p>
          <Button
            onClick={() => openLogin(`Join ${merchant.name}`)}
            className="mt-4 w-full"
            data-testid="btn-join"
          >
            Join {merchant.name}
          </Button>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-2">
        <Link href={`/company/${merchant.id}`} className={buttonClass("secondary", "md")}>
          {offers.length > 0 ? (
            <>
              <Ticket size={16} aria-hidden="true" />
              See {offers.length} offer{offers.length === 1 ? "" : "s"}
            </>
          ) : (
            "See this business"
          )}
        </Link>
      </div>
    </div>
  );
}
