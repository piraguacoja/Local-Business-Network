import { useAuth } from "@/lib/auth-context";
import { type Company, useGetCompanies, useGetOffers, useGetUsersMe, getGetUsersMeQueryKey } from "@workspace/api-client-react";
import { Link } from "wouter";
import { motion } from "framer-motion";

export default function Home() {
  const { currentUser } = useAuth();
  const { data: allCompanies = [] } = useGetCompanies();
  const { data: currentUserData } = useGetUsersMe({ query: { enabled: !!currentUser, queryKey: getGetUsersMeQueryKey() } });
  const { data: allOffers = [] } = useGetOffers();

  const followedIds = currentUserData?.followedCompanies ?? [];
  const companies = currentUser
    ? allCompanies.filter((c) => followedIds.includes(c.id))
    : [];

  return (
    <div className="min-h-[100dvh] bg-white flex flex-col font-sans text-[#1d1d1f]">
      {/* Hero tile — dark */}
      <section className="py-[80px] px-6 bg-[#272729] text-white flex flex-col items-center justify-center text-center">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-[40px] font-semibold tracking-[-0.374px] leading-[1.1] max-w-[640px] mb-4"
        >
          Discover local businesses near you
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="text-[17px] text-white/60 tracking-[-0.374px] leading-[1.47] max-w-[480px]"
        >
          Tap NFC cards to unlock rewards, collect points, and stay connected to the businesses you love.
        </motion.p>
      </section>

      {/* Feed */}
      <div className="flex-1 flex flex-col">
        {companies.length === 0 ? (
          <section className="py-[80px] px-6 bg-[#f5f5f7] flex flex-col items-center justify-center text-center">
            <p className="text-[40px] font-semibold tracking-[-0.374px] text-[#1d1d1f] mb-4">Your feed</p>
            <p className="text-[17px] text-[#7a7a7a] tracking-[-0.374px] leading-[1.47] max-w-[400px] mb-10">
              Follow local businesses to see their latest offers and updates here.
            </p>
            <Link
              href="/explore"
              className="rounded-full bg-[#0066cc] text-white px-[22px] py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform"
              data-testid="link-explore-cta"
            >
              Explore businesses
            </Link>
          </section>
        ) : (
          companies.map((company, index) => {
            const offerCount = allOffers.filter(
              (o) => o.companyId === company.id && o.isActive && new Date(o.expiresAt) > new Date()
            ).length;
            return (
              <CompanyTile key={company.id} company={company} offerCount={offerCount} index={index} />
            );
          })
        )}
      </div>
    </div>
  );
}

function CompanyTile({ company, offerCount, index }: { company: Company; offerCount: number; index: number }) {
  const isDark = index % 2 !== 0;

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, delay: index * 0.08 }}
      className={`py-[80px] px-6 flex flex-col items-center text-center ${
        isDark ? "bg-[#272729] text-white" : "bg-white text-[#1d1d1f]"
      }`}
    >
      {company.logo && (
        <img
          src={company.logo}
          alt={company.name}
          className="w-[120px] h-[120px] rounded-[18px] object-cover mb-6"
          style={{ boxShadow: "rgba(0, 0, 0, 0.22) 3px 5px 30px" }}
        />
      )}
      <h2 className="text-[28px] font-semibold tracking-[-0.374px] mb-2">{company.name}</h2>
      <p className={`text-[17px] tracking-[-0.374px] mb-6 ${isDark ? "text-white/60" : "text-[#7a7a7a]"}`}>
        {company.category}
      </p>
      {offerCount > 0 && (
        <div className={`mb-6 px-4 py-1.5 rounded-full text-[14px] tracking-[-0.224px] ${isDark ? "bg-white/10 text-white/80" : "bg-[#f5f5f7] text-[#1d1d1f]"}`}>
          {offerCount} active offer{offerCount === 1 ? "" : "s"}
        </div>
      )}
      <Link
        href={`/company/${company.id}`}
        className="rounded-full bg-[#0066cc] text-white px-[22px] py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform"
        data-testid={`link-visit-${company.id}`}
      >
        Visit page
      </Link>
    </motion.section>
  );
}
