import { Link } from "wouter";
import { Nfc, Stamp } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchants, useMyCards } from "@/lib/data/hooks";
import {
  BizMark,
  Button,
  EmptyState,
  SectionHeading,
  buttonClass,
} from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";
import { brandFrom } from "@/lib/brand";
import { IdentityCode } from "@/components/app/identity-code";
import { initialsOf } from "@/components/layout/navbar";
import { YourData } from "@/components/app/your-data";

export default function Profile() {
  const { uid, profile, currentUser, isLoadingUser, openLogin, logout } = useAuth();
  const { data: cards } = useMyCards(uid);
  const { data: merchants } = useMerchants();

  if (isLoadingUser) {
    return (
      <div className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6" aria-busy="true">
        <div className="h-20 rounded-[var(--radius)] bg-surface-2" />
        <div className="mt-6 h-56 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Loading your profile…</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-16 sm:py-24">
        <EmptyState
          icon={<Stamp size={18} aria-hidden="true" />}
          title="Your cards live here"
        titleAs="h1"
          body="Register with Google or your email — no password. You get one code every shop on the network can scan, and a card at each shop you join."
          action={
            <Button onClick={openLogin} data-testid="btn-profile-signin">
              Sign in or register
            </Button>
          }
        />
      </div>
    );
  }

  const byId = (id: string) => merchants.find((m) => m.id === id);
  const followedIds = currentUser.followedMerchants;
  const followed = merchants.filter((m) => followedIds.includes(m.id));
  const totalStamps = cards.reduce((sum, c) => sum + c.stamps, 0);
  const rewardsReady = cards.filter(
    (c) => c.stamps >= (byId(c.merchantId)?.stampGoal ?? 10),
  ).length;

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-5 border-b border-rule pb-7 sm:flex-row sm:items-center">
        <span
          aria-hidden="true"
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground font-display text-[22px] font-extrabold"
          data-testid="text-user-initials"
        >
          {initialsOf(currentUser.displayName ?? "")}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[28px] font-extrabold leading-tight" data-testid="text-username">
            {currentUser.displayName}
          </h1>
          <p className="text-[14px] text-muted-foreground" data-testid="text-useremail">
            {currentUser.email}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={logout}>
          Sign out
        </Button>
      </header>

      {/* The card staff scan. Identifies; authorizes nothing on its own. */}
      {profile?.identityToken && (
        <section className="mt-8">
          <SectionHeading title="Your card" />
          <IdentityCode token={profile.identityToken} name={currentUser.displayName ?? ""} />
        </section>
      )}

      <dl className="mt-8 grid grid-cols-3 gap-3" data-testid="stats-strip">
        {[
          { label: "Stamps", value: totalStamps, testId: "text-total-points" },
          { label: "Cards", value: cards.length },
          { label: "Rewards ready", value: rewardsReady },
        ].map((stat) => (
          <div key={stat.label} className="card-surface shadow-card px-4 py-3.5">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {stat.label}
            </dt>
            <dd
              className="font-display text-[26px] font-extrabold tnum leading-tight"
              data-testid={stat.testId}
            >
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <section className="mt-10">
        <SectionHeading title="Loyalty cards" count={cards.length || undefined} />
        {cards.length === 0 ? (
          <EmptyState
            icon={<Nfc size={18} aria-hidden="true" />}
            title="No cards yet"
            body="Show the card above at any member shop and staff will scan it."
            action={
              <Link href="/explore" className={buttonClass("primary", "sm")}>
                Find a business
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => {
              const merchant = byId(card.merchantId);
              return (
                <Link
                  key={card.id}
                  href={`/card/${card.merchantId}`}
                  className="block"
                  data-testid={`card-bonus-${card.id}`}
                >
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

      <section className="mt-10">
        <SectionHeading title="Following" count={followed.length || undefined} />
        {followed.length === 0 ? (
          <EmptyState
            title="Not following anyone yet"
            body="Following a shop keeps its offers on your home screen."
            action={
              <Link href="/explore" className={buttonClass("primary", "sm")} data-testid="link-explore-from-profile">
                Explore businesses
              </Link>
            }
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {followed.map((merchant) => (
              <li key={merchant.id}>
                <Link
                  href={`/company/${merchant.id}`}
                  className="card-surface flex items-center gap-3.5 p-3 transition-colors hover:bg-surface-2"
                  data-testid={`link-followed-${merchant.id}`}
                >
                  <BizMark name={merchant.name} logo={merchant.logo} size={44} />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold leading-tight">{merchant.name}</p>
                    <p className="text-[13px] text-muted-foreground">{merchant.category}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <YourData name={currentUser.displayName ?? "your"} />
    </div>
  );
}
