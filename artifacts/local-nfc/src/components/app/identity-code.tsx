import { QRCodeSVG } from "qrcode.react";
import { Chip } from "./kit";

/* =============================================================================
   The customer's identity card — the thing staff scan.

   The payload is a random 128-bit token, never the uid. It IDENTIFIES and
   authorizes nothing: a stranger who photographs it can, at most, cause stamps
   to be added to this card. Spending a reward takes a second confirmation.
   That is what makes it safe for the code to be static, which in turn is what
   makes an Apple Wallet pass possible.
   ========================================================================== */

export function IdentityCode({ token, name }: { token: string; name: string }) {
  return (
    <div className="card-surface shadow-card max-w-[520px] overflow-hidden sm:flex sm:items-center">
      <div className="flex justify-center bg-surface-2 p-6 sm:p-7">
        <div className="rounded-[10px] bg-white p-3" data-testid="identity-qr">
          <QRCodeSVG
            value={`localnfc:${token}`}
            size={148}
            level="M"
            marginSize={0}
            bgColor="#FFFFFF"
            fgColor="#14231C"
            title={`${name}'s LocalNFC card`}
          />
        </div>
      </div>

      <div className="border-t border-rule p-5 sm:flex-1 sm:border-l sm:border-t-0">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Member card
          </p>
          <Chip tone="brand">Active</Chip>
        </div>
        <p className="font-display mt-1.5 text-[19px] font-bold">{name}</p>
        <p className="mt-2 text-[14px] leading-[1.55] text-ink-2">
          Show this at the counter and staff scan it to add your stamp.
        </p>
        <p className="mt-3 text-[12px] text-muted-foreground">
          Safe to show anyone — it can only add stamps, never spend them.
        </p>
      </div>
    </div>
  );
}
