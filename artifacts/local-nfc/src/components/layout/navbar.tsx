import { Link, useLocation } from "wouter";
import { Stamp, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button, buttonClass } from "@/components/app/kit";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/profile", label: "My cards" },
];

export function Navbar() {
  const { currentUser, openLogin, logout } = useAuth();
  const [location] = useLocation();

  return (
    <header
      className="sticky top-0 z-50 border-b border-rule bg-background/85 backdrop-blur-md"
      data-testid="global-nav"
    >
      <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-2 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-[8px] py-2 pr-2"
          data-testid="link-nav-home"
        >
          <span
            aria-hidden="true"
            className="grid h-7 w-7 place-items-center rounded-[8px] bg-primary text-primary-foreground"
          >
            <Stamp size={16} strokeWidth={2.4} />
          </span>
          <span className="font-display text-[17px] font-extrabold tracking-[-0.02em]">
            Local<span className="text-primary">NFC</span>
          </span>
        </Link>

        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 sm:flex">
          {LINKS.map((link) => {
            const active =
              link.href === "/" ? location === "/" : location.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-[8px] px-3 text-[14px] font-semibold transition-colors",
                  active ? "bg-primary-soft text-primary" : "text-ink-2 hover:bg-surface-2 hover:text-foreground",
                )}
                data-testid={`link-nav-${link.label.toLowerCase().replace(/\s/g, "-")}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/admin"
            className="hidden h-11 items-center rounded-[8px] px-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground sm:inline-flex"
            data-testid="link-nav-admin"
          >
            Admin
          </Link>

          {currentUser ? (
            <>
              <Link
                href="/profile"
                className="flex h-11 items-center gap-2 rounded-[8px] pl-1 pr-2 text-[14px] font-semibold hover:bg-surface-2"
                data-testid="link-nav-profile"
              >
                <span
                  aria-hidden="true"
                  className="grid h-8 w-8 place-items-center rounded-full bg-primary-soft text-[12px] font-bold text-primary"
                >
                  {initialsOf(currentUser.displayName ?? "")}
                </span>
                <span className="hidden max-w-[12ch] truncate md:inline">{currentUser.displayName}</span>
              </Link>
              <button
                onClick={logout}
                className={buttonClass("ghost", "icon")}
                aria-label="Sign out"
                title="Sign out"
                data-testid="btn-signout"
              >
                <LogOut size={17} aria-hidden="true" />
              </button>
            </>
          ) : (
            <Button size="sm" onClick={openLogin} data-testid="btn-signin">
              Sign in
            </Button>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function initialsOf(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .join("")
    .toUpperCase()
    .slice(0, 2);
}
