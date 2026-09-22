import { Link, useLocation } from "wouter";
import { Home, QrCode, Search, Stamp } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Search },
  { href: "/code", label: "My code", icon: QrCode },
  { href: "/profile", label: "My cards", icon: Stamp },
];

/**
 * Phone navigation. This app is used standing at a counter with one hand, so
 * on small screens the primary destinations sit within thumb reach.
 */
export function TabBar() {
  const [location] = useLocation();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-rule bg-background/95 backdrop-blur-md sm:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      data-testid="tab-bar"
    >
      <ul className="mx-auto flex max-w-[560px]">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? location === "/" : location.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
                data-testid={`tab-${label.toLowerCase().replace(/\s/g, "-")}`}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
