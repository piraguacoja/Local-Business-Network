import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCompaniesId,
  useGetOffers,
  useGetUsersMeBonusCards,
  usePostUsersMeFollowsCompanyId,
  useDeleteUsersMeFollowsCompanyId,
  useGetUsersMe,
  getGetUsersMeQueryKey,
  getGetCompaniesIdQueryKey,
  getGetOffersQueryKey,
  getGetUsersMeBonusCardsQueryKey,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
import { motion } from "framer-motion";
import { Globe, Instagram, MapPin, Facebook } from "lucide-react";

function getTier(points: number): string {
  if (points >= 10) return 'Gold';
  if (points >= 5) return 'Silver';
  return 'Member';
}

function CircularProgress({ points, max = 10 }: { points: number; max?: number }) {
  const r = 44;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(points / max, 1);
  const dashoffset = circ * (1 - pct);
  return (
    <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
      <circle cx="56" cy="56" r={r} fill="none" stroke="#e0e0e0" strokeWidth="5" />
      <circle
        cx="56"
        cy="56"
        r={r}
        fill="none"
        stroke="#0066cc"
        strokeWidth="5"
        strokeDasharray={circ}
        strokeDashoffset={dashoffset}
        strokeLinecap="round"
        className="transition-all duration-1000 ease-out"
      />
    </svg>
  );
}

export default function CompanyPage() {
  const { id } = useParams<{ id: string }>();
  const { currentUser, openLogin } = useAuth();
  const queryClient = useQueryClient();

  const { data: company, isError } = useGetCompaniesId(id!, {
    query: { enabled: !!id, queryKey: getGetCompaniesIdQueryKey(id!) },
  });
  const { data: offers = [] } = useGetOffers({ companyId: id }, {
    query: { enabled: !!id, queryKey: getGetOffersQueryKey({ companyId: id }) },
  });
  const { data: bonusCards = [] } = useGetUsersMeBonusCards({
    query: { enabled: !!currentUser, queryKey: getGetUsersMeBonusCardsQueryKey() },
  });
  const { data: userData } = useGetUsersMe({ query: { enabled: !!currentUser, queryKey: getGetUsersMeQueryKey() } });

  const bonusCard = bonusCards.find((b) => b.companyId === id) ?? null;
  const isFollowing = userData?.followedCompanies.includes(id!) ?? false;

  const followMutation = usePostUsersMeFollowsCompanyId({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetUsersMeQueryKey() }),
    },
  });
  const unfollowMutation = useDeleteUsersMeFollowsCompanyId({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetUsersMeQueryKey() }),
    },
  });

  const handleFollow = () => {
    if (!currentUser) { openLogin(); return; }
    if (!id) return;
    if (isFollowing) {
      unfollowMutation.mutate({ companyId: id });
    } else {
      followMutation.mutate({ companyId: id });
    }
  };

  if (isError) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#1d1d1f] text-[17px]">
        Company not found.
      </div>
    );
  }

  if (!company) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#7a7a7a] text-[17px]">
        Loading...
      </div>
    );
  }

  const points = bonusCard?.points ?? 0;

  return (
    <div className="min-h-[100dvh] bg-white flex flex-col font-sans">

      {/* Hero — dark tile */}
      <section className="py-[80px] px-6 bg-[#272729] text-white flex flex-col items-center text-center">
        {company.logo && (
          <motion.img
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            src={company.logo}
            alt={company.name}
            className="w-[140px] h-[140px] rounded-[24px] object-cover mb-8"
            style={{ boxShadow: "rgba(0, 0, 0, 0.22) 3px 5px 30px" }}
          />
        )}
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-[40px] font-semibold tracking-[-0.374px] leading-[1.1] mb-3"
        >
          {company.name}
        </motion.h1>
        <p className="text-[17px] text-white/60 tracking-[-0.374px] leading-[1.47] max-w-[560px] mb-8">
          {company.description}
        </p>

        <div className="flex gap-3 flex-wrap justify-center">
          <button
            onClick={handleFollow}
            className={`rounded-full px-[22px] py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform ${
              isFollowing
                ? "border border-white/40 text-white bg-transparent"
                : "bg-[#0066cc] text-white"
            }`}
            data-testid="btn-follow-toggle"
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        </div>

        {/* Social links */}
        {(company.socialLinks.website || company.socialLinks.instagram || company.socialLinks.mapsUrl || company.socialLinks.facebook) && (
          <div className="flex gap-5 mt-8">
            {company.socialLinks.website && (
              <a href={company.socialLinks.website} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white transition-colors" data-testid="link-website">
                <Globe size={18} />
              </a>
            )}
            {company.socialLinks.instagram && (
              <a href={`https://instagram.com/${company.socialLinks.instagram}`} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white transition-colors" data-testid="link-instagram">
                <Instagram size={18} />
              </a>
            )}
            {company.socialLinks.facebook && (
              <a href={`https://facebook.com/${company.socialLinks.facebook}`} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white transition-colors" data-testid="link-facebook">
                <Facebook size={18} />
              </a>
            )}
            {company.socialLinks.mapsUrl && (
              <a href={company.socialLinks.mapsUrl} target="_blank" rel="noreferrer" className="text-white/50 hover:text-white transition-colors" data-testid="link-maps">
                <MapPin size={18} />
              </a>
            )}
          </div>
        )}
      </section>

      {/* Bonus card — parchment tile */}
      <section className="py-[80px] px-6 bg-[#f5f5f7]">
        <div className="max-w-[720px] mx-auto">
          <h2 className="text-[28px] font-semibold tracking-[-0.374px] text-center text-[#1d1d1f] mb-8">
            Your loyalty card
          </h2>
          <div className="bg-white rounded-[18px] border border-[#e0e0e0] p-8 flex flex-col items-center text-center">
            <div className="relative w-[112px] h-[112px] flex items-center justify-center mb-4">
              <CircularProgress points={points} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[28px] font-semibold text-[#1d1d1f] leading-none">{points}</span>
                <span className="text-[12px] text-[#7a7a7a]">/ 10</span>
              </div>
            </div>

            {points >= 10 ? (
              <div className="mt-2">
                <p className="text-[17px] font-semibold text-[#0066cc] tracking-[-0.374px]">Reward unlocked!</p>
                <p className="text-[14px] text-[#7a7a7a] mt-1 tracking-[-0.224px]">Show this screen to staff to claim your reward.</p>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-[17px] text-[#1d1d1f] tracking-[-0.374px] font-semibold">{getTier(points)}</p>
                <p className="text-[14px] text-[#7a7a7a] mt-1 tracking-[-0.224px]">
                  {10 - points} more visit{10 - points === 1 ? "" : "s"} to unlock your reward
                </p>
              </div>
            )}

            {!currentUser && (
              <button
                onClick={openLogin}
                className="mt-6 text-[14px] text-[#0066cc] tracking-[-0.224px]"
                data-testid="btn-login-for-points"
              >
                Sign in to track your points
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Offers — white tile */}
      <section className="py-[80px] px-6 bg-white">
        <div className="max-w-[720px] mx-auto">
          <h2 className="text-[28px] font-semibold tracking-[-0.374px] text-center text-[#1d1d1f] mb-8">
            Active offers
          </h2>
          {offers.length === 0 ? (
            <p className="text-center text-[17px] text-[#7a7a7a] tracking-[-0.374px]">
              No active offers right now.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {offers.map((offer) => (
                <div
                  key={offer.id}
                  className="bg-white rounded-[18px] border border-[#e0e0e0] p-6"
                  data-testid={`card-offer-${offer.id}`}
                >
                  <h3 className="text-[20px] font-semibold tracking-[-0.374px] text-[#1d1d1f] mb-2">
                    {offer.title}
                  </h3>
                  <p className="text-[17px] text-[#7a7a7a] tracking-[-0.374px] leading-[1.47] mb-4">
                    {offer.description}
                  </p>
                  <p className="text-[12px] text-[#7a7a7a] uppercase tracking-[0.08px] font-semibold">
                    Valid until {new Date(offer.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
