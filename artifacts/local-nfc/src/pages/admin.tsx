import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Lock, Plus, QrCode, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useAllOffers, useIsAdmin, useMerchants } from "@/lib/data/hooks";
import {
  createMerchant,
  createOffer,
  deleteOffer,
  setOfferActive,
} from "@/lib/data/mutations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import {
  BizMark,
  Button,
  Chip,
  EmptyState,
  Field,
  PageHeader,
  SectionHeading,
  TextField,
  buttonClass,
  inputClass,
} from "@/components/app/kit";

const EMPTY_MERCHANT = {
  id: "",
  name: "",
  category: "",
  description: "",
  logo: "",
  stampGoal: "10",
  rewardText: "",
  brandColor: "#0F5132",
  website: "",
  instagram: "",
  mapsUrl: "",
  googlePlaceId: "",
};
const EMPTY_OFFER = { merchantId: "", title: "", description: "", expiresAt: "" };

export default function Admin() {
  const { uid, isLoadingUser } = useAuth();
  const isAdmin = useIsAdmin(uid);

  const { data: merchants } = useMerchants();
  const { data: offers, loading: offersLoading } = useAllOffers();

  const [showMerchantForm, setShowMerchantForm] = useState(false);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [newMerchant, setNewMerchant] = useState(EMPTY_MERCHANT);
  const [newOffer, setNewOffer] = useState(EMPTY_OFFER);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(undefined), 3000);
  };

  if (isLoadingUser) {
    return (
      <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6" aria-busy="true">
        <div className="h-24 rounded-[var(--radius)] bg-surface-2" />
        <span className="sr-only">Checking access…</span>
      </div>
    );
  }

  /* P0 operator gate. A rejected operator used to see "Offers (0)" with no way
     to tell a missing permission from an empty database — now it says which. */
  if (!isAdmin) {
    return <NotAnOperator uid={uid} />;
  }

  const handleCreateMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    const slug = newMerchant.id.trim().toLowerCase();
    try {
      await createMerchant(slug, {
        name: newMerchant.name.trim(),
        category: newMerchant.category.trim(),
        description: newMerchant.description.trim(),
        logo: newMerchant.logo.trim(),
        joinSlug: slug,
        subscriptionActive: true,
        brandColor: newMerchant.brandColor,
        stampGoal: Number(newMerchant.stampGoal) || 10,
        rewardText: newMerchant.rewardText.trim() || "a reward",
        stampCooldownMinutes: 240,
        locations: [],
        googlePlaceId: newMerchant.googlePlaceId.trim(),
        socialLinks: {
          website: newMerchant.website.trim() || undefined,
          instagram: newMerchant.instagram.trim() || undefined,
          mapsUrl: newMerchant.mapsUrl.trim() || undefined,
        },
      });
      setNewMerchant(EMPTY_MERCHANT);
      setShowMerchantForm(false);
      flash("Business added.");
    } catch (err) {
      setError(`Could not save that business. ${(err as Error).message}`);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      await createOffer({
        merchantId: newOffer.merchantId,
        title: newOffer.title.trim(),
        description: newOffer.description.trim(),
        expiresAt: new Date(newOffer.expiresAt).toISOString(),
        isActive: true,
      });
      setNewOffer(EMPTY_OFFER);
      setShowOfferForm(false);
      flash("Offer published.");
    } catch (err) {
      setError(`Could not publish that offer. ${(err as Error).message}`);
    }
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader
        eyebrow="Operator"
        title="Admin"
        description="Manage the businesses on the network and the offers they run."
      />

      {notice && (
        <p
          role="status"
          className="mb-6 rounded-[10px] border border-primary bg-primary-soft px-3.5 py-2.5 text-[13px] font-semibold text-primary"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-[10px] border border-destructive bg-destructive-soft px-3.5 py-2.5 text-[13px] font-semibold"
        >
          {error}
        </p>
      )}

      {/* ------------------------------ Businesses ---------------------------- */}
      <section className="mb-10">
        <SectionHeading
          title="Businesses"
          count={merchants.length}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowMerchantForm((v) => !v)}
              aria-expanded={showMerchantForm}
              aria-controls="merchant-form"
              data-testid="btn-toggle-company-form"
            >
              <Plus size={14} aria-hidden="true" />
              New business
              {showMerchantForm ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </Button>
          }
        />

        <AnimatePresence initial={false}>
          {showMerchantForm && (
            <motion.form
              id="merchant-form"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              onSubmit={handleCreateMerchant}
              className="overflow-hidden"
            >
              <div className="card-surface mb-4 space-y-4 bg-surface-2 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    id="merchant-name"
                    label="Name"
                    required
                    value={newMerchant.name}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Café Nero"
                    data-testid="input-company-name"
                  />
                  <TextField
                    id="merchant-category"
                    label="Category"
                    required
                    value={newMerchant.category}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, category: e.target.value }))}
                    placeholder="Coffee"
                    data-testid="input-company-category"
                  />
                  <TextField
                    id="merchant-slug"
                    label="Slug"
                    required
                    hint="Becomes the document id and the /j/<slug> join address."
                    value={newMerchant.id}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, id: e.target.value }))}
                    placeholder="cafe-nero"
                    data-testid="input-company-slug"
                  />
                  <TextField
                    id="merchant-logo"
                    label="Logo URL"
                    type="url"
                    value={newMerchant.logo}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, logo: e.target.value }))}
                    placeholder="https://…"
                    data-testid="input-company-logo"
                  />
                  <TextField
                    id="merchant-goal"
                    label="Stamps to a reward"
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={newMerchant.stampGoal}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, stampGoal: e.target.value }))}
                  />
                  <Field
                    id="merchant-brand"
                    label="Brand colour"
                    hint="Text and tints are derived from this, so contrast can't break."
                  >
                    <div className="flex items-center gap-2">
                      <input
                        id="merchant-brand"
                        type="color"
                        value={newMerchant.brandColor}
                        onChange={(e) => setNewMerchant((p) => ({ ...p, brandColor: e.target.value }))}
                        className="h-11 w-14 shrink-0 cursor-pointer rounded-[10px] border border-input bg-surface p-1"
                      />
                      <output className="font-mono text-[13px] text-muted-foreground">
                        {newMerchant.brandColor.toUpperCase()}
                      </output>
                    </div>
                  </Field>
                  <TextField
                    id="merchant-reward"
                    label="The reward"
                    hint="Shown to the customer: “10 stamps earns …”"
                    value={newMerchant.rewardText}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, rewardText: e.target.value }))}
                    placeholder="a free coffee"
                  />
                  <TextField
                    id="merchant-description"
                    label="Description"
                    className="sm:col-span-2"
                    value={newMerchant.description}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, description: e.target.value }))}
                    placeholder="What the shop is known for"
                    data-testid="input-company-desc"
                  />
                  <TextField
                    id="merchant-website"
                    label="Website"
                    type="url"
                    value={newMerchant.website}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, website: e.target.value }))}
                    placeholder="https://…"
                  />
                  <TextField
                    id="merchant-instagram"
                    label="Instagram handle"
                    value={newMerchant.instagram}
                    onChange={(e) => setNewMerchant((p) => ({ ...p, instagram: e.target.value }))}
                    placeholder="cafenero"
                  />
                  <TextField
                    id="merchant-place-id"
                    label="Google Place ID"
                    className="sm:col-span-2"
                    hint="Optional. With it, customers who come back are invited to review the shop on Google — never in exchange for anything. Find it at developers.google.com/maps/documentation/places/web-service/place-id"
                    value={newMerchant.googlePlaceId}
                    onChange={(e) =>
                      setNewMerchant((p) => ({ ...p, googlePlaceId: e.target.value }))
                    }
                    placeholder="ChIJ…"
                    data-testid="input-company-placeid"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" data-testid="btn-create-company">
                    Create business
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowMerchantForm(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {merchants.length === 0 ? (
          <EmptyState
            title="No businesses yet"
            body="Add one above, or restore the demo set with: pnpm --filter @workspace/scripts run seed"
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {merchants.map((m) => (
              <li
                key={m.id}
                className="card-surface flex items-center gap-3.5 p-3"
                data-testid={`row-company-${m.id}`}
              >
                <BizMark name={m.name} logo={m.logo} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-tight">{m.name}</p>
                  <p className="text-[13px] text-muted-foreground">
                    /j/{m.joinSlug} · {m.category} · {m.stampGoal} stamps
                  </p>
                </div>
                <Chip tone={m.subscriptionActive ? "brand" : "neutral"}>
                  {m.subscriptionActive ? "Active" : "Inactive"}
                </Chip>
                <Link
                  href={`/m/poster/${m.id}`}
                  className={buttonClass("ghost", "sm")}
                  aria-label={`Counter poster for ${m.name}`}
                  data-testid={`link-poster-${m.id}`}
                >
                  <QrCode size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">Poster</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* -------------------------------- Offers ------------------------------ */}
      <section>
        <SectionHeading
          title="Offers"
          count={offers.length}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowOfferForm((v) => !v)}
              aria-expanded={showOfferForm}
              aria-controls="offer-form"
              disabled={merchants.length === 0}
              data-testid="btn-toggle-offer-form"
            >
              <Plus size={14} aria-hidden="true" />
              New offer
              {showOfferForm ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </Button>
          }
        />

        <AnimatePresence initial={false}>
          {showOfferForm && (
            <motion.form
              id="offer-form"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              onSubmit={handleCreateOffer}
              className="overflow-hidden"
            >
              <div className="card-surface mb-4 space-y-4 bg-surface-2 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="offer-merchant" label="Business" required className="sm:col-span-2">
                    <select
                      id="offer-merchant"
                      required
                      className={inputClass}
                      value={newOffer.merchantId}
                      onChange={(e) => setNewOffer((p) => ({ ...p, merchantId: e.target.value }))}
                      data-testid="select-offer-company"
                    >
                      <option value="">Select a business</option>
                      {merchants.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <TextField
                    id="offer-title"
                    label="Title"
                    required
                    value={newOffer.title}
                    onChange={(e) => setNewOffer((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Free croissant"
                    data-testid="input-offer-title"
                  />
                  <TextField
                    id="offer-expires"
                    label="Expires on"
                    type="date"
                    required
                    value={newOffer.expiresAt}
                    onChange={(e) => setNewOffer((p) => ({ ...p, expiresAt: e.target.value }))}
                    data-testid="input-offer-expires"
                  />
                  <TextField
                    id="offer-description"
                    label="Description"
                    className="sm:col-span-2"
                    value={newOffer.description}
                    onChange={(e) => setNewOffer((p) => ({ ...p, description: e.target.value }))}
                    placeholder="What the customer gets"
                    data-testid="input-offer-desc"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" data-testid="btn-create-offer">
                    Publish offer
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowOfferForm(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {offersLoading ? (
          <p className="text-[14px] text-muted-foreground">Loading offers…</p>
        ) : offers.length === 0 ? (
          <EmptyState
            title="No offers yet"
            body="Publish one above and it appears on the shop's page straight away."
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {offers.map((o) => {
              const merchantName = merchants.find((m) => m.id === o.merchantId)?.name ?? o.merchantId;
              const isExpired = new Date(o.expiresAt) < new Date();
              return (
                <li
                  key={o.id}
                  className="card-surface flex items-center gap-4 p-3"
                  data-testid={`row-offer-${o.id}`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-tight">{o.title}</p>
                    <p className="text-[13px] text-muted-foreground">
                      {merchantName} · expires{" "}
                      {new Date(o.expiresAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>

                  {isExpired && <Chip tone="neutral">Expired</Chip>}

                  <div className="flex shrink-0 items-center gap-3">
                    <label className="flex items-center gap-2 text-[13px] font-semibold text-ink-2">
                      <span className="hidden sm:inline">Live</span>
                      <Switch
                        checked={o.isActive}
                        onCheckedChange={(next) => setOfferActive(o.id, next)}
                        aria-label={`${o.isActive ? "Deactivate" : "Activate"} ${o.title}`}
                        data-testid={`btn-toggle-offer-${o.id}`}
                      />
                    </label>

                    <ConfirmButton
                      trigger={
                        <button
                          className={buttonClass("ghost", "iconSm", "text-muted-foreground hover:text-destructive")}
                          aria-label={`Delete offer ${o.title}`}
                          data-testid={`btn-delete-offer-${o.id}`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      }
                      title={`Delete “${o.title}”?`}
                      description="The offer disappears from the business page immediately. This cannot be undone."
                      confirmLabel="Delete offer"
                      onConfirm={() => void deleteOffer(o.id)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function NotAnOperator({ uid }: { uid: string | null }) {
  return (
    <div className="mx-auto max-w-[460px] px-4 py-16 sm:py-24">
      <div className="card-surface shadow-raised p-6">
        <span
          aria-hidden="true"
          className="grid h-11 w-11 place-items-center rounded-full bg-primary-soft text-primary"
        >
          <Lock size={19} />
        </span>
        <h1 className="font-display mt-4 text-[24px] font-extrabold leading-tight">
          Operator access needed
        </h1>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-ink-2">
          This area manages the businesses and offers everyone sees. Access is granted per
          account, not by a shared password.
        </p>
        <p className="mt-4 text-[13px] font-semibold">Grant it to this session:</p>
        <pre className="mt-2 overflow-x-auto rounded-[8px] border border-rule bg-surface-2 p-3 text-[12px] leading-relaxed">
          pnpm --filter @workspace/scripts run grant-admin {uid ?? "<uid>"}
        </pre>
        <p className="mt-3 text-[12px] text-muted-foreground">
          Real merchant accounts with owner and staff roles arrive in P1; this document-based
          gate is the stand-in until then.
        </p>
      </div>
    </div>
  );
}

/** Destructive actions ask first. */
function ConfirmButton({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={buttonClass("secondary", "sm")}>Cancel</AlertDialogCancel>
          <AlertDialogAction className={buttonClass("danger", "sm")} onClick={onConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
