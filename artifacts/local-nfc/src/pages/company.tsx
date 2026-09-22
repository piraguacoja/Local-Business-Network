import { useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Facebook, Globe, Instagram, MapPin, Ticket } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchant, useMyCards, useOffers } from "@/lib/data/hooks";
import { followMerchant, unfollowMerchant } from "@/lib/data/mutations";
import { isLive } from "@/lib/data/types";
import {
  BizMark,
  Button,
  Chip,
  EmptyState,
  SectionHeading,
  buttonClass,
} from "@/components/app/kit";
import { StampCard } from "@/components/app/stamp-card";
import { OfferCard } from "@/components/app/business-card";

export default function CompanyPage() {
  const { id } = useParams<{ id: string }>();
  const { uid, currentUser, openLogin } = useAuth();
  const [pending, setPending] = useState(false);

  const { data: merchant, loading, error } = useMerchant(id);
  const { data: allOffers } = useOffers(id);
  const { data: cards } = useMyCards(uid);

  const offers = allOffers.filter((o) => isLive(o));
  const card = cards.find((c) => c.merchantId === id);
  const points = card?.stamps ?? 0;
  const isFollowing = currentUser?.followedMerchants.includes(id!) ?? false;

  const handleFollow = async () => {
    if (!currentUser || !uid || !id) {
      openLogin();
      return;
    }
    setPending(true);
    try {
      if (isFollowing) await unfollowMerchant(uid, id);
      else await followMerchant(uid, id);
    } finally {
      setPending(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1120px] px-4 py-10 sm:px-6" aria-busy="true">
        <div className="h-6 w-24 rounded bg-surface-2" />
        <div className="mt-6 h-28 rounded-[var(--radius)] bg-surface-2" />
        <div className="mt-4 h-64 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Loading business…</span>
      </div>
    );
  }

  if (!merchant || error) {
    return (
      <div className="mx-auto max-w-[560px] px-4 py-20">
        <EmptyState
          title="We can’t find that business"
        titleAs="h1"
          body="It may have left the network, or the link is out of date."
          action={
            <Link href="/explore" className={buttonClass("primary", "sm")}>
              Back to the directory
            </Link>
          }
        />
      </div>
    );
  }

  const social = merchant.socialLinks ?? {};
  const socialLinks = [
    social.website && { href: social.website, label: `${merchant.name} website`, Icon: Globe, key: "website" },
    social.instagram && {
      href: `https://instagram.com/${social.instagram}`,
      label: `${merchant.name} on Instagram`,
      Icon: Instagram,
      key: "instagram",
    },
    social.facebook && {
      href: `https://facebook.com/${social.facebook}`,
      label: `${merchant.name} on Facebook`,
      Icon: Facebook,
      key: "facebook",
    },
    social.mapsUrl && { href: social.mapsUrl, label: `${merchant.name} on the map`, Icon: MapPin, key: "maps" },
  ].filter(Boolean) as { href: string; label: string; Icon: typeof Globe; key: string }[];

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/explore"
        className="inline-flex h-11 items-center gap-1.5 -ml-2 rounded-[8px] px-2 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        All businesses
      </Link>

      <header className="mt-2 flex flex-col gap-5 border-b border-rule pb-7 sm:flex-row sm:items-start">
        <BizMark name={merchant.name} logo={merchant.logo} size={72} className="rounded-[12px]" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {merchant.category}
          </p>
          <h1 className="font-display mt-1.5 text-[30px] font-extrabold leading-[1.1] sm:text-[36px]">
            {merchant.name}
          </h1>
          {merchant.description && (
            <p className="mt-3 max-w-[60ch] text-[15px] leading-[1.6] text-ink-2">
              {merchant.description}
            </p>
          )}

          {socialLinks.length > 0 && (
            <ul className="mt-3 flex flex-wrap items-center gap-1 -ml-2">
              {socialLinks.map(({ href, label, Icon, key }) => (
                <li key={key}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={label}
                    title={label}
                    className={buttonClass("ghost", "icon")}
                    data-testid={`link-${key}`}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Button
          variant={isFollowing ? "soft" : "primary"}
          onClick={handleFollow}
          aria-pressed={isFollowing}
          disabled={pending}
          className="sm:mt-6"
          data-testid="btn-follow-toggle"
        >
          {isFollowing ? "Following" : "Follow"}
        </Button>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10">
        <aside>
          <SectionHeading title="Your card" />
          <StampCard
            points={points}
            rewardsClaimed={card?.rewardsClaimed}
            goal={merchant.stampGoal}
            companyName={merchant.name}
          />
          <p className="mt-3 text-[13px] text-muted-foreground">
            {merchant.stampGoal} stamps earns {merchant.rewardText}.
          </p>
          {card && (
            <Link
              href={`/card/${merchant.id}`}
              className={buttonClass("primary", "sm", "mt-3 w-full")}
              data-testid="btn-open-card"
            >
              Open my card
            </Link>
          )}
          {!card && (
            <div className="mt-3 rounded-[var(--radius)] border border-dashed border-rule-strong bg-surface-2 p-4">
              <p className="text-[14px] text-ink-2">
                {currentUser
                  ? "You don’t have a card here yet."
                  : "Register with Google or your email to collect stamps here."}
              </p>
              {/* One join flow everywhere: the same page the counter QR opens. */}
              <Link
                href={`/j/${merchant.joinSlug}?t=app`}
                className={buttonClass("primary", "sm", "mt-3 w-full")}
                data-testid="btn-get-card"
              >
                Get this card
              </Link>
            </div>
          )}
        </aside>

        <section>
          <SectionHeading title="Current offers" count={offers.length || undefined} />
          {offers.length === 0 ? (
            <EmptyState
              icon={<Ticket size={18} aria-hidden="true" />}
              title="No offers running right now"
              body={`Follow ${merchant.name} and we’ll put their next one on your home screen.`}
              action={
                !isFollowing ? (
                  <Button size="sm" onClick={handleFollow}>
                    Follow {merchant.name}
                  </Button>
                ) : (
                  <Chip tone="brand">You’re following</Chip>
                )
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {offers.map((offer) => (
                <OfferCard key={offer.id} offer={offer} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
