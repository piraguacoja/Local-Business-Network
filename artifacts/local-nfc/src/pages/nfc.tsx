import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  usePostNfcSlugTap,
  getGetUsersMeBonusCardsQueryKey,
  ApiError,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
import { motion } from "framer-motion";

export default function NfcLanding() {
  const { slug } = useParams<{ slug: string }>();
  const [, setLocation] = useLocation();
  const { openLogin } = useAuth();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"loading" | "stamped" | "guest" | "notfound">("loading");
  const [companyId, setCompanyId] = useState<string | null>(null);

  const tapMutation = usePostNfcSlugTap();

  useEffect(() => {
    if (!slug) { setLocation("/"); return; }

    tapMutation.mutate(
      { slug },
      {
        onSuccess: (data) => {
          setCompanyId(data.bonusCard.companyId);
          setStatus("stamped");
          queryClient.invalidateQueries({ queryKey: getGetUsersMeBonusCardsQueryKey() });
        },
        onError: (error) => {
          const apiError = error as unknown as ApiError;
          if (apiError.status === 404) {
            setStatus("notfound");
          } else {
            // 401 or any other error → guest state
            setStatus("guest");
          }
        },
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Redirect after stamped
  useEffect(() => {
    if (status !== "stamped" || !companyId) return;
    const timer = setTimeout(() => setLocation(`/company/${companyId}`), 2200);
    return () => clearTimeout(timer);
  }, [status, companyId, setLocation]);

  // Redirect after not found
  useEffect(() => {
    if (status !== "notfound") return;
    const timer = setTimeout(() => setLocation("/"), 2000);
    return () => clearTimeout(timer);
  }, [status, setLocation]);

  // Redirect guest after delay
  useEffect(() => {
    if (status !== "guest") return;
    const timer = setTimeout(() => setLocation("/explore"), 3000);
    return () => clearTimeout(timer);
  }, [status, setLocation]);

  return (
    <div className="min-h-screen bg-[#272729] flex flex-col items-center justify-center px-6">
      {status === "notfound" ? (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-[17px] text-white/60 tracking-[-0.374px]"
        >
          Business not found. Redirecting...
        </motion.p>
      ) : (
        <>
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 240, damping: 22 }}
            className="w-[112px] h-[112px] bg-white rounded-full flex items-center justify-center mb-8"
            style={{ boxShadow: "0 0 60px rgba(0, 102, 204, 0.35)" }}
          >
            {status === "stamped" ? (
              <motion.svg
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.3 }}
                width="44"
                height="44"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#0066cc"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <motion.polyline
                  points="20 6 9 17 4 12"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.5, delay: 0.3 }}
                />
              </motion.svg>
            ) : (
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#0066cc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22C6.5 22 2 17.5 2 12S6.5 2 12 2s10 4.5 10 10-4.5 10-10 10z" />
                <path d="M12 8v4l3 3" />
              </svg>
            )}
          </motion.div>

          <motion.h1
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.25 }}
            className="text-[28px] font-semibold tracking-[-0.374px] text-white text-center mb-3"
          >
            {status === "stamped" ? "Point awarded!" : "Connecting..."}
          </motion.h1>

          <motion.p
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-[17px] text-white/60 tracking-[-0.374px] text-center mb-8"
          >
            {status === "stamped"
              ? "Your loyalty card has been stamped. Redirecting..."
              : "Sign in to earn points on every visit."}
          </motion.p>

          {status === "guest" && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              onClick={openLogin}
              className="rounded-full bg-[#0066cc] text-white px-[22px] py-[11px] text-[17px] tracking-[-0.374px] active:scale-95 transition-transform"
              data-testid="btn-nfc-signin"
            >
              Sign in to earn points
            </motion.button>
          )}
        </>
      )}
    </div>
  );
}
