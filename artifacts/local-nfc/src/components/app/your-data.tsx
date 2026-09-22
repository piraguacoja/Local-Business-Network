import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { deleteMyAccount, exportMyData } from "@/lib/data/functions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, SectionHeading, inputClass } from "./kit";
import { cn } from "@/lib/utils";

/* =============================================================================
   The customer's data rights, on their own profile (GDPR arts. 15, 17, 20).

   Download: everything held about them, as a JSON file.
   Delete: typed confirmation, because it cannot be undone — their cards and
   stamps go with it. The shops keep a count of past visits with nothing that
   points back at the person.
   ========================================================================== */

export function YourData({ name }: { name: string }) {
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");

  const download = async () => {
    setBusy("export");
    setError(null);
    try {
      const data = await exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `localnfc-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as { message?: string }).message ?? "The download didn’t work. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const erase = async () => {
    setBusy("delete");
    setDeleteError(null);
    try {
      await deleteMyAccount(typed.trim());
      // The account no longer exists; drop the local session with it.
      await signOut(auth);
      window.location.assign("/");
    } catch (err) {
      setDeleteError((err as { message?: string }).message ?? "That didn’t work. Try again.");
      setBusy(null);
    }
  };

  return (
    <section className="mt-10" aria-labelledby="your-data">
      <SectionHeading title="Your data" />
      <div id="your-data" className="card-surface divide-y divide-rule">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">Download a copy</p>
            <p className="text-[13px] text-muted-foreground">
              Your profile, cards, every stamp and reward, and where you joined.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void download()}
            disabled={busy !== null}
            data-testid="btn-export"
          >
            <Download size={14} aria-hidden="true" />
            {busy === "export" ? "Preparing…" : "Download"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">Delete your account</p>
            <p className="text-[13px] text-muted-foreground">
              Removes your cards and stamps for good. This can’t be undone.
            </p>
          </div>
          <AlertDialog
            onOpenChange={(open) => {
              if (!open) {
                setTyped("");
                setDeleteError(null);
              }
            }}
          >
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" disabled={busy !== null} data-testid="btn-delete-account">
                <Trash2 size={14} aria-hidden="true" />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {name}’s account?</AlertDialogTitle>
                <AlertDialogDescription>
                  Every card and every stamp goes, and your code stops working. Shops keep a count of
                  past visits with nothing that identifies you. Type DELETE to confirm.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <label htmlFor="confirm-delete" className="sr-only">
                Type DELETE to confirm
              </label>
              <input
                id="confirm-delete"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className={cn(inputClass, "font-mono")}
                autoComplete="off"
                autoCapitalize="characters"
                data-testid="input-confirm-delete"
              />
              {deleteError && (
                <p role="alert" className="text-[13px] font-semibold text-destructive">
                  {deleteError}
                </p>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my account</AlertDialogCancel>
                <Button
                  onClick={() => void erase()}
                  disabled={typed.trim() !== "DELETE" || busy !== null}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  data-testid="btn-confirm-delete"
                >
                  {busy === "delete" ? "Deleting…" : "Delete for good"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
