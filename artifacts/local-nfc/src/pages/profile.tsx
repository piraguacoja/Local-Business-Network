import { useAuth } from "@/lib/auth-context";
import {
  useGetUsersMe,
  useGetUsersMeBonusCards,
  useGetCompanies,
  getGetUsersMeQueryKey,
  getGetUsersMeBonusCardsQueryKey,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { motion } from "framer-motion";

function getTier(points: number): string {
  if (points >= 10) return 'Gold';
  if (points >= 5) return 'Silver';
  return 'Member';
}

function MiniProgress({ points, max = 10 }: { points: number; max?: number }) {
  const r = 24;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(points / max, 1);
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" className="-rotate-90">
      <circle cx="30" cy="30" r={r} fill="none" stroke="#e0e0e0" strokeWidth="4" />
      <circle
        cx="30"
        cy="30"
        r={r}
        fill="none"
        stroke="#0066cc"
        strokeWidth="4"
        strokeDasharray={circ}
        strokeDashoffset={circ * (1 - pct)}
        strokeLinecap="round"
        className="transition-all duration-700 ease-out"
      />
    </svg>
  );
}

export default function Profile() {
  const { currentUser, isLoadingUser, openLogin } = useAuth();

  const { data: userData } = useGetUsersMe({ query: { enabled: !!currentUser, queryKey: getGetUsersMeQueryKey() } });
  const { data: bonusCardsRaw = [] } = useGetUsersMeBonusCards({ query: { enabled: !!currentUser, queryKey: getGetUsersMeBonusCardsQueryKey() } });
  const { data: allCompanies = [] } = useGetCompanies();

  const bonusCards = bonusCardsRaw.map((card) => ({
    ...card,
    companyName: allCompanies.find((c) => c.id === card.companyId)?.name ?? "Unknown",
  }));

  const followedIds = userData?.followedCompanies ?? [];
  const followedCompanies = allCompanies.filter((c) => followedIds.includes(c.id));

  if (isLoadingUser) {
    return (
      <div className="min-h-[100dvh] bg-[#f5f5f7] flex items-center justify-center">
        <div className="text-[17px] text-[#7a7a7a] tracking-[-0.374px]">Loading...</div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-[100dvh] bg-[#f5f5f7] flex flex-col items-center justify-center px-6 text-center">
        <h2 className="text-[28px] font-semibold tracking-[-0.374px] text-[#1d1d1f] mb-4">Your profile</h2>
        <p className="text-[17px] text-[#7a7a7a] tracking-[-0.374px] leading-[1.47] mb-8 max-w-[360px]">
          Sign in to track your loyalty points, bonus cards, and followed businesses.
        </p>
        <button
          onClick={openLogin}
          className="rounded-full bg-[#0066cc] text-white px-[22px] py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform"
          data-testid="btn-profile-signin"
        >
          Sign in
        </button>
      </div>
    );
  }

  const totalPoints = bonusCards.reduce((acc, c) => acc + c.points, 0);
  const initials = currentUser.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="min-h-[100dvh] font-sans text-[#1d1d1f]">
      {/* Header — white tile */}
      <section className="py-[60px] px-6 bg-white text-center border-b border-[#e0e0e0]">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center"
        >
          <div
            className="w-[80px] h-[80px] rounded-full bg-[#1d1d1f] text-white flex items-center justify-center text-[24px] font-semibold mb-4"
            data-testid="text-user-initials"
          >
            {initials}
          </div>
          <h1 className="text-[28px] font-semibold tracking-[-0.374px] mb-1" data-testid="text-username">
            {currentUser.name}
          </h1>
          <p className="text-[14px] text-[#7a7a7a] tracking-[-0.224px] mb-5" data-testid="text-useremail">
            {currentUser.email}
          </p>
          <div className="rounded-full bg-[#f5f5f7] border border-[#e0e0e0] px-5 py-2 text-[14px] tracking-[-0.224px] font-semibold text-[#1d1d1f]" data-testid="text-total-points">
            {totalPoints} total point{totalPoints === 1 ? "" : "s"}
          </div>
        </motion.div>
      </section>

      {/* Loyalty cards — parchment tile */}
      <section className="py-[60px] px-6 bg-[#f5f5f7]">
        <div className="max-w-[800px] mx-auto">
          <h2 className="text-[21px] font-semibold tracking-[0.231px] text-[#1d1d1f] mb-6">
            Loyalty cards
          </h2>
          {bonusCards.length === 0 ? (
            <p className="text-[17px] text-[#7a7a7a] tracking-[-0.374px]">
              Tap a business NFC card to start collecting points.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {bonusCards.map((card) => (
                <motion.div
                  key={card.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-[18px] border border-[#e0e0e0] p-6 flex items-center justify-between"
                  data-testid={`card-bonus-${card.id}`}
                >
                  <div>
                    <h3 className="text-[17px] font-semibold tracking-[-0.374px] mb-1">{card.companyName}</h3>
                    <span className="text-[12px] text-[#7a7a7a] uppercase tracking-[0.08px] font-semibold">
                      {getTier(card.points)}
                    </span>
                    {card.points >= 10 && (
                      <p className="text-[12px] text-[#0066cc] mt-1 tracking-[-0.12px]">Reward ready</p>
                    )}
                  </div>
                  <div className="relative w-[60px] h-[60px] flex items-center justify-center flex-shrink-0">
                    <MiniProgress points={card.points} />
                    <span className="absolute text-[13px] font-semibold text-[#1d1d1f] rotate-90">
                      {card.points}
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Followed businesses — white tile */}
      <section className="py-[60px] px-6 bg-white">
        <div className="max-w-[800px] mx-auto">
          <h2 className="text-[21px] font-semibold tracking-[0.231px] text-[#1d1d1f] mb-6">
            Followed businesses
          </h2>
          {followedCompanies.length === 0 ? (
            <div>
              <p className="text-[17px] text-[#7a7a7a] tracking-[-0.374px] mb-6">
                You are not following any businesses yet.
              </p>
              <Link
                href="/explore"
                className="rounded-full border border-[#0066cc] text-[#0066cc] px-[22px] py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform inline-block"
                data-testid="link-explore-from-profile"
              >
                Explore businesses
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {followedCompanies.map((company) => (
                <Link
                  key={company.id}
                  href={`/company/${company.id}`}
                  className="bg-white rounded-[18px] border border-[#e0e0e0] p-4 flex items-center gap-4 hover:bg-[#f5f5f7] transition-colors"
                  data-testid={`link-followed-${company.id}`}
                >
                  {company.logo ? (
                    <img
                      src={company.logo}
                      alt={company.name}
                      className="w-[48px] h-[48px] rounded-[12px] object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-[48px] h-[48px] rounded-[12px] bg-[#e0e0e0] flex-shrink-0 flex items-center justify-center text-[18px] font-semibold text-[#7a7a7a]">
                      {company.name[0]}
                    </div>
                  )}
                  <div>
                    <h3 className="text-[17px] font-semibold tracking-[-0.374px]">{company.name}</h3>
                    <p className="text-[14px] text-[#7a7a7a] tracking-[-0.224px]">{company.category}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
