import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCompanies,
  useGetUsersMe,
  usePostUsersMeFollowsCompanyId,
  useDeleteUsersMeFollowsCompanyId,
  getGetUsersMeQueryKey,
} from "@workspace/api-client-react";

import { useAuth } from "@/lib/auth-context";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { motion } from "framer-motion";

export default function Explore() {
  const [search, setSearch] = useState("");
  const { currentUser, openLogin } = useAuth();
  const queryClient = useQueryClient();

  const { data: companies = [] } = useGetCompanies();
  const { data: userData } = useGetUsersMe({ query: { enabled: !!currentUser, queryKey: getGetUsersMeQueryKey() } });

  const followedIds = userData?.followedCompanies ?? [];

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

  const filtered = companies.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.category.toLowerCase().includes(search.toLowerCase()),
  );

  const grouped = filtered.reduce<Record<string, typeof companies>>((acc, comp) => {
    acc[comp.category] = acc[comp.category] || [];
    acc[comp.category].push(comp);
    return acc;
  }, {});

  const handleFollow = (companyId: string, isFollowing: boolean) => {
    if (!currentUser) { openLogin(); return; }
    if (isFollowing) {
      unfollowMutation.mutate({ companyId });
    } else {
      followMutation.mutate({ companyId });
    }
  };

  return (
    <div className="min-h-[100dvh] font-sans text-[#1d1d1f]">
      {/* Search header — white tile */}
      <section className="pt-[60px] pb-[48px] px-6 bg-white text-center">
        <h1 className="text-[40px] font-semibold tracking-[-0.374px] mb-8 text-[#1d1d1f]">Explore</h1>
        <div className="max-w-[480px] mx-auto relative">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-[#7a7a7a]" size={16} />
          <input
            type="search"
            placeholder="Search businesses or categories"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-[44px] rounded-full border border-[#e0e0e0] bg-white pl-11 pr-5 text-[17px] text-[#1d1d1f] tracking-[-0.374px] outline-none focus:border-[#0066cc] transition-colors"
            data-testid="input-search"
          />
        </div>
      </section>

      {/* Companies grid — parchment tile */}
      <section className="py-[60px] px-6 bg-[#f5f5f7]">
        <div className="max-w-[1200px] mx-auto w-full">
          {Object.keys(grouped).length === 0 ? (
            <p className="text-center text-[#7a7a7a] text-[17px] tracking-[-0.374px]">
              No businesses found.
            </p>
          ) : (
            Object.entries(grouped).map(([category, comps]) => (
              <div key={category} className="mb-[56px]">
                <h2 className="text-[21px] font-semibold tracking-[0.231px] text-[#1d1d1f] mb-6 pb-2 border-b border-[#e0e0e0]">
                  {category}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {comps.map((company, i) => {
                    const isFollowing = followedIds.includes(company.id);
                    return (
                      <motion.div
                        key={company.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        className="bg-white rounded-[18px] border border-[#e0e0e0] p-6 flex flex-col items-center text-center"
                        data-testid={`card-company-${company.id}`}
                      >
                        <Link href={`/company/${company.id}`} className="flex flex-col items-center w-full">
                          {company.logo ? (
                            <img
                              src={company.logo}
                              alt={company.name}
                              className="w-[100px] h-[100px] rounded-[18px] object-cover mb-4"
                              style={{ boxShadow: "rgba(0, 0, 0, 0.22) 3px 5px 30px" }}
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-[18px] bg-[#f5f5f7] mb-4 flex items-center justify-center text-[28px] font-semibold text-[#7a7a7a]">
                              {company.name[0]}
                            </div>
                          )}
                          <h3 className="text-[20px] font-semibold tracking-[-0.374px] mb-1 text-[#1d1d1f]">
                            {company.name}
                          </h3>
                          <span className="text-[14px] text-[#7a7a7a] tracking-[-0.224px] mb-6">
                            {company.category}
                          </span>
                        </Link>
                        <button
                          onClick={() => handleFollow(company.id, isFollowing)}
                          className={`w-full rounded-full py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform ${
                            isFollowing
                              ? "border border-[#0066cc] text-[#0066cc] bg-transparent"
                              : "bg-[#0066cc] text-white"
                          }`}
                          data-testid={`btn-follow-${company.id}`}
                        >
                          {isFollowing ? "Following" : "Follow"}
                        </button>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
