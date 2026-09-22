import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useMerchants, useMyCards, useOffers } from "@/lib/data/hooks";
import { followMerchant, unfollowMerchant } from "@/lib/data/mutations";
import { isLive } from "@/lib/data/types";
import { EmptyState, PageHeader, inputClass } from "@/components/app/kit";
import { BusinessCard } from "@/components/app/business-card";
import { cn } from "@/lib/utils";

const ALL = "All";

export default function Explore() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL);
  const [pending, setPending] = useState(false);
  const { uid, currentUser, openLogin } = useAuth();

  const { data: merchants } = useMerchants();
  const { data: offers } = useOffers();
  const { data: cards } = useMyCards(uid);

  const followedIds = currentUser?.followedMerchants ?? [];

  const categories = useMemo(
    () => [ALL, ...Array.from(new Set(merchants.map((m) => m.category))).sort()],
    [merchants],
  );

  const query = search.trim().toLowerCase();
  const filtered = merchants.filter((m) => {
    const matchesCategory = category === ALL || m.category === category;
    const matchesQuery =
      !query ||
      m.name.toLowerCase().includes(query) ||
      m.category.toLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });

  const liveOffers = offers.filter((o) => isLive(o));

  const handleFollow = async (merchantId: string, isFollowing: boolean) => {
    // Following is tied to the account, so it needs a claimed one.
    if (!currentUser || !uid) {
      openLogin();
      return;
    }
    setPending(true);
    try {
      if (isFollowing) await unfollowMerchant(uid, merchantId);
      else await followMerchant(uid, merchantId);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Directory"
        title="Explore the network"
        description="Every shop on LocalNFC. Follow one to keep its offers on your home screen."
      />

      <div className="mb-6 flex flex-col gap-4">
        <div className="relative max-w-[420px]">
          <label htmlFor="explore-search" className="sr-only">
            Search businesses by name or category
          </label>
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="explore-search"
            type="search"
            placeholder="Search by name or category"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn(inputClass, "pl-10", search && "pr-11")}
            data-testid="input-search"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-[8px] text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {categories.length > 2 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {categories.map((cat) => {
              const active = cat === category;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  aria-pressed={active}
                  className={cn(
                    "h-9 rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
                    active
                      ? "border-transparent bg-primary text-primary-foreground"
                      : "border-rule-strong bg-surface text-ink-2 hover:bg-surface-2 hover:text-foreground",
                  )}
                  data-testid={`filter-${cat.toLowerCase().replace(/\s/g, "-")}`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <p className="mb-4 text-[13px] text-muted-foreground" aria-live="polite">
        <span className="tnum">{filtered.length}</span> business
        {filtered.length === 1 ? "" : "es"}
        {category !== ALL && ` in ${category}`}
        {query && ` matching “${search.trim()}”`}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search size={18} aria-hidden="true" />}
          title={merchants.length === 0 ? "No shops yet" : "Nothing matched"}
          body={
            merchants.length === 0
              ? "The first businesses are joining LocalNFC now. Check back soon."
              : "Try a different name, or clear the filters to see the whole directory."
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((merchant) => {
            const isFollowing = followedIds.includes(merchant.id);
            return (
              <BusinessCard
                key={merchant.id}
                merchant={merchant}
                offerCount={liveOffers.filter((o) => o.merchantId === merchant.id).length}
                points={cards.find((c) => c.merchantId === merchant.id)?.stamps}
                isFollowing={isFollowing}
                onToggleFollow={() => handleFollow(merchant.id, isFollowing)}
                pending={pending}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
