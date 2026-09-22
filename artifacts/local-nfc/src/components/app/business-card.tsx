import { Link } from "wouter";
import { Ticket } from "lucide-react";
import type { Merchant, Offer } from "@/lib/data/types";
import { BizMark, Button, Chip } from "./kit";
import { StampStrip } from "./stamp-card";

/**
 * One business, as a row of information rather than a marketing tile: mark,
 * name, category, what is live right now, and the single action that matters.
 */
export function BusinessCard({
  merchant,
  offerCount = 0,
  points,
  goal,
  isFollowing,
  onToggleFollow,
  pending,
}: {
  merchant: Merchant;
  offerCount?: number;
  points?: number;
  goal?: number;
  isFollowing?: boolean;
  onToggleFollow?: () => void;
  pending?: boolean;
}) {
  return (
    <div
      className="card-surface shadow-card flex flex-col gap-4 p-4"
      data-testid={`card-company-${merchant.id}`}
    >
      <div className="flex items-start gap-3">
        {/* One link over mark, name and category — a 52px target, not a 14px one. */}
        <Link
          href={`/company/${merchant.id}`}
          className="group flex min-w-0 flex-1 items-start gap-3 rounded-[8px]"
          data-testid={`link-company-${merchant.id}`}
        >
          <BizMark name={merchant.name} logo={merchant.logo} size={52} />
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-semibold leading-tight transition-colors group-hover:text-primary">
              {merchant.name}
            </h3>
            <p className="mt-0.5 text-[13px] text-muted-foreground">{merchant.category}</p>
          </div>
        </Link>
      </div>

      {(offerCount > 0 || (points !== undefined && points > 0)) && (
        <div className="-mt-1 flex flex-wrap items-center gap-1.5">
          {offerCount > 0 && (
            <Chip tone="brand">
              <Ticket size={12} aria-hidden="true" />
              {offerCount} offer{offerCount === 1 ? "" : "s"}
            </Chip>
          )}
          {points !== undefined && points > 0 && <Chip tone="earned">{points} stamps</Chip>}
        </div>
      )}

      {points !== undefined && points > 0 && (
        <StampStrip points={points} goal={goal ?? merchant.stampGoal} />
      )}

      {onToggleFollow && (
        <Button
          variant={isFollowing ? "soft" : "secondary"}
          size="sm"
          onClick={onToggleFollow}
          disabled={pending}
          aria-pressed={!!isFollowing}
          className="w-full"
          data-testid={`btn-follow-${merchant.id}`}
        >
          {isFollowing ? "Following" : "Follow"}
        </Button>
      )}
    </div>
  );
}

export function OfferCard({
  offer,
  companyName,
  href,
}: {
  offer: Offer;
  companyName?: string;
  href?: string;
}) {
  const expires = new Date(offer.expiresAt);
  const days = Math.ceil((expires.getTime() - Date.now()) / 86_400_000);

  return (
    <article
      className="card-surface shadow-card p-4 sm:p-5"
      data-testid={`card-offer-${offer.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {companyName && (
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {href ? (
                <Link
                  href={href}
                  className="inline-flex min-h-6 items-center rounded-[4px] transition-colors hover:text-primary"
                >
                  {companyName}
                </Link>
              ) : (
                companyName
              )}
            </p>
          )}
          <h3 className="text-[16px] font-semibold leading-tight mt-1">{offer.title}</h3>
        </div>
        {days <= 7 && days >= 0 && (
          <Chip tone="neutral">{days === 0 ? "Last day" : `${days}d left`}</Chip>
        )}
      </div>
      {offer.description && (
        <p className="text-[14px] leading-[1.55] text-ink-2 mt-2">{offer.description}</p>
      )}
      <p className="text-[12px] text-muted-foreground mt-3">
        Valid until{" "}
        <time dateTime={offer.expiresAt}>
          {expires.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </time>
      </p>
    </article>
  );
}
