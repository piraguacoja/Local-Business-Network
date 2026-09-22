import { useMemo } from "react";
import { Link, useParams } from "wouter";
import { Nfc, Ticket } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchants, useMyCards, useOffers } from "@/lib/data/hooks";
import { isLive } from "@/lib/data/types";
import { Button, EmptyState, buttonClass } from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";
import { IdentityCode } from "@/components/app/identity-code";

/* =============================================================================
   The tag landing page.

   This used to grant a stamp: a public slug, a POST, a point. Anyone who
   photographed the tag could stamp themselves from anywhere, forever, without
   buying anything. It is now discovery only — it introduces the shop and shows
   the customer the card staff will scan. Issuing a stamp moved to the merchant
   side (P1), where it sits next to a transaction.
   ========================================================================== */

export default function NfcLanding() {
  const { slug } = useParams<{ slug: string }>();
  const { uid, profile, currentUser, openLogin } = useAuth();

  const { data: merchants, loading } = useMerchants();
  const { data: allOffers } = useOffers();
  const { data: cards } = useMyCards(uid);

  const merchant = useMemo(
    () => merchants.find((m) => m.joinSlug === slug || m.id === slug),
    [merchants, slug],
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-[440px] px-4 py-16" aria-busy="true">
        <div className="h-40 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Reading the card…</span>
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16 sm:py-24">
        <EmptyState
          icon={<Nfc size={18} aria-hidden="true" />}
          title="That card isn’t registered"
        titleAs="h1"
          body="This tag doesn’t belong to a business on the network yet. Ask the shop to check their LocalNFC setup."
          action={
            <Link href="/explore" className={buttonClass("primary", "sm")}>
              Browse businesses
            </Link>
          }
        />
      </div>
    );
  }

  const card = cards.find((c) => c.merchantId === merchant.id);
  const offers = allOffers.filter((o) => o.merchantId === merchant.id && isLive(o));

  return (
    <div className="mx-auto max-w-[520px] px-4 py-10 sm:py-14">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary-soft text-primary">
          <Nfc size={24} aria-hidden="true" />
        </span>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          You’re at
        </p>
        <h1 className="font-display mt-1 text-[30px] font-extrabold leading-tight">
          {merchant.name}
        </h1>
        <p className="mt-2 text-[15px] leading-[1.55] text-ink-2">
          {merchant.stampGoal} stamps here earns {merchant.rewardText}.
        </p>
      </div>

      <div className="mt-8">
        <StampCard
          points={card?.stamps ?? 0}
          rewardsClaimed={card?.rewardsClaimed}
          goal={merchant.stampGoal}
          companyName={merchant.name}
        />
      </div>

      {currentUser && profile?.identityToken ? (
        <>
          <p className="mt-8 text-center text-[14px] font-semibold">
            Show this to staff to collect today’s stamp.
          </p>
          <div className="mt-3">
            <IdentityCode token={profile.identityToken} name={currentUser.displayName ?? ""} />
          </div>
        </>
      ) : (
        <div className="mt-6 rounded-[var(--radius)] border border-dashed border-rule-strong bg-surface-2 p-5 text-center">
          <p className="text-[15px] font-semibold">Set up your card first</p>
          <p className="mt-1.5 text-[14px] leading-[1.55] text-ink-2">
            It takes one field. Then staff can scan you at the counter and the stamp is yours.
          </p>
          <Button onClick={openLogin} className="mt-4 w-full" data-testid="btn-nfc-signin">
            Set up your card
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
