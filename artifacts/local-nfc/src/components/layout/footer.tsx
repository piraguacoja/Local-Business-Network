import { Link } from "wouter";
import { Stamp } from "lucide-react";

/**
 * Deliberately small. Every link here goes somewhere real — the previous
 * footer carried six href="#" placeholders and three duplicate destinations.
 */
export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t border-rule bg-surface-2" data-testid="footer">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 place-items-center rounded-[8px] bg-primary text-primary-foreground"
          >
            <Stamp size={16} strokeWidth={2.4} />
          </span>
          <div>
            <p className="font-display text-[15px] font-extrabold tracking-[-0.02em]">
              Local<span className="text-primary">NFC</span>
            </p>
            <p className="text-[12px] text-muted-foreground">
              One tap, one stamp. © {year}
            </p>
          </div>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-1 gap-y-1">
          {[
            { href: "/explore", label: "Explore" },
            { href: "/profile", label: "My cards" },
            { href: "/admin", label: "For businesses" },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex h-11 items-center rounded-[8px] px-3 text-[14px] font-medium text-ink-2 transition-colors hover:bg-surface hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
