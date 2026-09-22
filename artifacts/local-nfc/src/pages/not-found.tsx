import { Link } from "wouter";
import { MapPinOff } from "lucide-react";
import { EmptyState, buttonClass } from "@/components/app/kit";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-[560px] px-4 py-16 sm:py-24">
      <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Error 404
      </p>
      <EmptyState
        icon={<MapPinOff size={18} aria-hidden="true" />}
        title="This page isn’t on the map"
        titleAs="h1"
        body="The link may be broken, or the page has moved somewhere else."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/" className={buttonClass("primary", "sm")} data-testid="link-notfound-home">
              Back to home
            </Link>
            <Link
              href="/explore"
              className={buttonClass("secondary", "sm")}
              data-testid="link-notfound-explore"
            >
              Browse businesses
            </Link>
          </div>
        }
      />
    </div>
  );
}
