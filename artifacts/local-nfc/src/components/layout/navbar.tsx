import { Link } from "wouter";
import { useAuth } from "@/lib/auth-context";

export function Navbar() {
  const { currentUser, openLogin, logout } = useAuth();

  return (
    <nav className="h-[44px] bg-black text-white flex items-center justify-between px-6 sticky top-0 z-50 text-[12px] font-sans font-normal tracking-[-0.12px]">
      <div className="flex gap-6 items-center">
        <Link href="/" className="font-semibold text-white hover:text-white/80 transition-colors" data-testid="link-nav-home">
          Local NFC
        </Link>
        <Link href="/explore" className="text-white/80 hover:text-white transition-colors" data-testid="link-nav-explore">
          Explore
        </Link>
      </div>

      <div className="flex gap-5 items-center">
        <Link href="/admin" className="text-white/50 hover:text-white/80 transition-colors" data-testid="link-nav-admin">
          Admin
        </Link>
        {currentUser ? (
          <>
            <Link href="/profile" className="text-white/80 hover:text-white transition-colors" data-testid="link-nav-profile">
              {currentUser.name}
            </Link>
            <button
              onClick={logout}
              className="text-white/60 hover:text-white transition-colors"
              data-testid="btn-signout"
            >
              Sign out
            </button>
          </>
        ) : (
          <button
            onClick={openLogin}
            className="text-white/80 hover:text-white transition-colors"
            data-testid="btn-signin"
          >
            Sign in
          </button>
        )}
      </div>
    </nav>
  );
}
