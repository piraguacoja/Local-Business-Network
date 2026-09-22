import { useState } from "react";
import { useLocation, useParams } from "wouter";
import { ArrowLeft, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMerchant } from "@/lib/data/hooks";
import { brandFrom } from "@/lib/brand";
import { BizMark, Button, EmptyState, inputClass } from "@/components/app/kit";
import { cn } from "@/lib/utils";

/* =============================================================================
   The counter poster — what a new customer scans with their own camera.

   It encodes the public join URL, /j/<joinSlug>?t=<terminal>. The terminal is
   only attribution ("which counter brought this person in"); the link grants
   nothing, so the poster is safe to put in a window.

   Lives under /m/ so it renders in the bare shell: nothing to print but the
   poster. The controls above it are hidden in print.
   ========================================================================== */

const TERMINAL = /^[a-z0-9][a-z0-9-]{0,31}$/i;

export default function Poster() {
  const { merchantId } = useParams<{ merchantId: string }>();
  const { data: merchant, loading } = useMerchant(merchantId);
  const [terminal, setTerminal] = useState("counter");
  const [, navigate] = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-[560px] px-4 py-16" aria-busy="true">
        <div className="h-96 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Loading the poster…</span>
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16">
        <EmptyState title="No such business" titleAs="h1" body="Check the link and try again." />
      </div>
    );
  }

  const brand = brandFrom(merchant.brandColor);
  const validTerminal = TERMINAL.test(terminal.trim()) ? terminal.trim().toLowerCase() : "";
  const base = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}`;
  const joinUrl = `${base}/j/${merchant.joinSlug}${validTerminal ? `?t=${validTerminal}` : ""}`;

  return (
    <div className="mx-auto max-w-[620px] px-4 py-6 print:max-w-none print:p-0">
      <div className="mb-6 print:hidden">
        <Button
          variant="ghost"
          size="sm"
          // Opened from the admin list or the till screen — go back to whichever.
          onClick={() => (window.history.length > 1 ? window.history.back() : navigate("/"))}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back
        </Button>
        <h1 className="font-display mt-3 text-[24px] font-extrabold leading-tight">
          Counter poster
        </h1>
        <p className="mt-1 text-[14px] leading-[1.55] text-ink-2">
          Print it and put it where customers wait. Scanning it lets someone register and take your
          card — it never grants a stamp, so it is safe in a window.
        </p>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label htmlFor="terminal" className="block text-[13px] font-semibold">
              Where is this poster going?
            </label>
            <p className="mb-1.5 mt-0.5 text-[12px] text-muted-foreground">
              Letters, numbers and dashes — e.g. counter, till-2, window. Shows up in your sign-up
              numbers.
            </p>
            <input
              id="terminal"
              value={terminal}
              onChange={(e) => setTerminal(e.target.value)}
              className={cn(inputClass, !validTerminal && terminal && "border-destructive")}
              aria-invalid={!validTerminal && !!terminal}
              autoComplete="off"
              data-testid="input-terminal"
            />
          </div>
          <Button onClick={() => window.print()} data-testid="btn-print">
            <Printer size={16} aria-hidden="true" />
            Print
          </Button>
        </div>
      </div>

      {/* The poster itself. */}
      <article
        className="overflow-hidden rounded-[18px] border border-rule bg-surface text-center shadow-card print:rounded-none print:border-0 print:shadow-none"
        data-testid="poster"
      >
        <div className="px-8 pb-6 pt-10" style={{ backgroundColor: brand.base, color: brand.on }}>
          <div className="mx-auto w-fit rounded-[12px] bg-surface p-1">
            <BizMark name={merchant.name} logo={merchant.logo} size={56} />
          </div>
          <h2 className="font-display mt-4 text-[34px] font-extrabold leading-[1.05]">
            {merchant.name}
          </h2>
          <p className="mt-2 text-[18px] font-semibold opacity-90">
            {merchant.stampGoal} stamps = {merchant.rewardText}
          </p>
        </div>

        <div className="px-8 py-9">
          <p className="font-display text-[26px] font-extrabold leading-tight">
            Scan to get your loyalty card
          </p>
          <div className="mx-auto mt-6 w-fit rounded-[14px] border border-rule bg-white p-4">
            <QRCodeSVG
              value={joinUrl}
              size={240}
              level="M"
              marginSize={0}
              bgColor="#FFFFFF"
              fgColor="#14231C"
              title={`Join ${merchant.name} on LocalNFC`}
            />
          </div>
          <ol className="mx-auto mt-7 max-w-[34ch] space-y-1.5 text-left text-[16px] leading-[1.45] text-ink-2">
            <li>1. Point your phone’s camera at the code.</li>
            <li>2. Register with Google or your email — no password.</li>
            <li>3. Show your card at the till. We stamp it every visit.</li>
          </ol>
          <p className="mt-7 break-all font-mono text-[12px] text-muted-foreground">{joinUrl}</p>
        </div>
      </article>
    </div>
  );
}
