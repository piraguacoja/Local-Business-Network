import { Link } from "wouter";
import { Nfc, QrCode, Search, Ticket } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchants, useMyCards, useOffers, useReviewAsks } from "@/lib/data/hooks";
import { isLive, type Merchant } from "@/lib/data/types";
import { Button, buttonClass, EmptyState, PageHeader, SectionHeading } from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";
import { brandFrom } from "@/lib/brand";
import { BusinessCard, OfferCard } from "@/components/app/business-card";
import { ReviewAskCard, pickReviewAsk } from "@/components/app/review-ask";

export default function Home() {
  const { uid, currentUser, openLogin } = useAuth();
  const { data: merchants } = useMerchants();
  const { data: allOffers } = useOffers();
  const { data: cards } = useMyCards(uid);
  const { data: reviewAsks } = useReviewAsks(uid);

  const byId = (id: string): Merchant | undefined => merchants.find((m) => m.id === id);
  const followedIds = currentUser?.followedMerchants ?? [];
  const followed = merchants.filter((m) => followedIds.includes(m.id));

  const liveOffers = allOffers.filter((o) => isLive(o));
  const myOffers = liveOffers.filter((o) => followedIds.includes(o.merchantId));
  const totalStamps = cards.reduce((sum, c) => sum + c.stamps, 0);
  const readyCount = cards.filter((c) => c.stamps >= (byId(c.merchantId)?.stampGoal ?? 10)).length;

  if (!currentUser) {
    return (
      <SignedOutHome
        merchantCount={merchants.length}
        offerCount={liveOffers.length}
        onSignIn={openLogin}
      />
    );
  }

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow={greeting()}
        title={currentUser.displayName!.split(" ")[0]}
        description={
          totalStamps > 0
            ? `${totalStamps} stamp${totalStamps === 1 ? "" : "s"} collected across ${cards.length} card${cards.length === 1 ? "" : "s"}.`
            : "Ask a member shop to scan your card and your first stamp lands here."
        }
        actions={
          <>
            {/* The counter action comes first: it is why the app is open. */}
            <Link href="/code" className={buttonClass("primary", "sm")} data-testid="link-my-code">
              <QrCode size={15} aria-hidden="true" />
              My QR card
            </Link>
            <Link href="/explore" className={buttonClass("secondary", "sm")}>
              <Search size={15} aria-hidden="true" />
              Find businesses
            </Link>
          </>
        }
      />

      {/* One invitation at a time, for the shop they were at most recently. */}
      {(() => {
        const ask = uid ? pickReviewAsk(merchants, cards, reviewAsks) : null;
        return ask ? (
          <ReviewAskCard
            uid={uid!}
            merchant={ask.merchant}
            card={ask.card}
            reason={ask.reason}
            className="mb-8"
          />
        ) : null;
      })()}

      {readyCount > 0 && (
        <div
          className="mb-8 flex items-center gap-3 rounded-[var(--radius)] border border-accent-fill bg-accent-soft px-4 py-3"
          data-testid="banner-reward-ready"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-fill text-foreground">
            <Ticket size={16} aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold">
            {readyCount} reward{readyCount === 1 ? "" : "s"} ready to claim.
            <span className="font-normal text-ink-2"> Show your card at the counter.</span>
          </p>
        </div>
      )}

      <section className="mb-10">
        <SectionHeading title="Your cards" count={cards.length || undefined} />
        {cards.length === 0 ? (
          <EmptyState
            icon={<Nfc size={18} aria-hidden="true" />}
            title="No stamps yet"
            body="Show your card at any member shop. Staff scan it, and your first stamp appears here straight away."
            action={
              <Link href="/explore" className={buttonClass("primary", "sm")}>
                Browse businesses
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => {
              const merchant = byId(card.merchantId);
              return (
                <Link key={card.id} href={`/card/${card.merchantId}`} className="block">
                  <StampCard
                    points={card.stamps}
                    rewardsClaimed={card.rewardsClaimed}
                    goal={merchant?.stampGoal ?? 10}
                    companyName={merchant?.name ?? "Unknown business"}
                    brand={merchant ? brandFrom(merchant.brandColor) : undefined}
                    logo={merchant?.logo}
                    compact
                  />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="mb-10">
        <SectionHeading
          title="Offers for you"
          count={myOffers.length || undefined}
          action={
            <Link
              href="/explore"
              className="inline-flex h-11 items-center rounded-[8px] px-2 -mr-2 text-[13px] font-semibold text-primary hover:underline"
            >
              See all businesses
            </Link>
          }
        />
        {myOffers.length === 0 ? (
          <EmptyState
            icon={<Ticket size={18} aria-hidden="true" />}
            title={followed.length === 0 ? "You are not following anyone yet" : "No live offers right now"}
            body={
              followed.length === 0
                ? "Follow the shops you visit and their offers show up here."
                : "The businesses you follow have nothing running today."
            }
            action={
              followed.length === 0 ? (
                <Link href="/explore" className={buttonClass("primary", "sm")}>
                  Explore businesses
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {myOffers.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                companyName={byId(offer.merchantId)?.name}
                href={`/company/${offer.merchantId}`}
              />
            ))}
          </div>
        )}
      </section>

      {followed.length > 0 && (
        <section>
          <SectionHeading title="Following" count={followed.length} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {followed.map((merchant) => (
              <BusinessCard
                key={merchant.id}
                merchant={merchant}
                offerCount={liveOffers.filter((o) => o.merchantId === merchant.id).length}
                points={cards.find((c) => c.merchantId === merchant.id)?.stamps}
                goal={merchant.stampGoal}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function SignedOutHome({
  merchantCount,
  offerCount,
  onSignIn,
}: {
  merchantCount: number;
  offerCount: number;
  onSignIn: () => void;
}) {
  return (
    <div className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6 sm:py-14">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            The high street, in your pocket
          </p>
          <h1 className="font-display mt-3 text-[34px] font-extrabold leading-[1.08] sm:text-[44px]">
            Every loyalty card you own, on one phone.
          </h1>
          <p className="mt-4 max-w-[48ch] text-[16px] leading-[1.6] text-ink-2">
            Show your card at the counter, staff scan it, and the stamp lands instantly — no app
            to open, no paper card to lose, no plastic in your wallet.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Button onClick={onSignIn} data-testid="btn-home-signin">
              Set up your card
            </Button>
            <Link href="/explore" className={buttonClass("secondary", "md")}>
              <Search size={16} aria-hidden="true" />
              Browse businesses
            </Link>
          </div>

          <dl className="mt-9 flex gap-8 border-t border-rule pt-5">
            <div>
              <dt className="text-[12px] uppercase tracking-[0.1em] text-muted-foreground">
                Businesses
              </dt>
              <dd className="font-display text-[26px] font-extrabold tnum">{merchantCount}</dd>
            </div>
            <div>
              <dt className="text-[12px] uppercase tracking-[0.1em] text-muted-foreground">
                Live offers
              </dt>
              <dd className="font-display text-[26px] font-extrabold tnum">{offerCount}</dd>
            </div>
            <div>
              <dt className="text-[12px] uppercase tracking-[0.1em] text-muted-foreground">
                Stamps to a reward
              </dt>
              <dd className="font-display text-[26px] font-extrabold tnum">10</dd>
            </div>
          </dl>
        </div>

        <div className="lg:justify-self-end lg:w-[360px]">
          <StampCard points={7} companyName="Café Nero" />
          <p className="mt-3 text-center text-[13px] text-muted-foreground">
            Seven visits in. Three to go.
          </p>
        </div>
      </div>

      <section className="mt-16 border-t border-rule pt-10">
        <SectionHeading title="How it works" />
        <ol className="grid gap-4 sm:grid-cols-3">
          {[
            { n: 1, t: "Show your card", d: "Open your card, or the pass in your Wallet, at the counter." },
            { n: 2, t: "Staff scan it", d: "One stamp per visit, added to that shop's card straight away." },
            { n: 3, t: "Claim your reward", d: "A full card unlocks the reward. Staff confirm as they hand it over." },
          ].map((step) => (
            <li key={step.n} className="card-surface shadow-card p-5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground font-display text-[15px] font-bold tnum">
                {step.n}
              </span>
              <h3 className="mt-3 text-[16px] font-semibold">{step.t}</h3>
              <p className="mt-1.5 text-[14px] leading-[1.55] text-ink-2">{step.d}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
