import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useVerifyPin } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { ShieldCheck } from "lucide-react";
import { DialogPortal, DialogOverlay } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// No unlock state is persisted — every play action requires PIN for locked playlists.

// ─── Hook ─────────────────────────────────────────────────────────────────────
/**
 * useLockGate
 *
 * Usage:
 *   const { checkLock, LockDialog } = useLockGate();
 *
 *   // In JSX: render {LockDialog} once somewhere in the component tree.
 *
 *   // Before playing:
 *   checkLock(accountId, () => navigate("/player?..."));
 *
 * If the account is not locked, `onUnlocked` fires immediately.
 * If the account is locked, PIN is required EVERY time — no unlock state is cached.
 *
 * The dialog uses zIndex 9999 so it always appears above the fullscreen player (z-100).
 */
export function useLockGate() {
  // Fetch ALL accounts including hidden ones so that hidden+locked playlists
  // still enforce the PIN gate when their content appears in lists.
  const { data: accounts } = useQuery<{ id: number; isLocked: boolean }[]>({
    queryKey: ["accounts-all-for-lock-gate"],
    queryFn: () => fetch("/api/accounts?includeHidden=true").then(r => r.json()),
  });
  const verifyPin = useVerifyPin();
  const { toast } = useToast();

  const [pending, setPending] = useState<{
    accountId: number;
    onUnlocked: () => void;
  } | null>(null);
  const [pin, setPin] = useState("");

  // accountId → isLocked map built from account list
  const lockMap = useMemo(() => {
    const map = new Map<number, boolean>();
    if (accounts) {
      for (const a of accounts as any[]) {
        map.set(a.id, !!(a.isLocked));
      }
    }
    return map;
  }, [accounts]);

  /**
   * Call before navigating to the player.
   * @param accountId  The account that owns the content (null/undefined = skip check)
   * @param onUnlocked Callback to run when access is granted
   */
  const checkLock = (
    accountId: number | null | undefined,
    onUnlocked: () => void,
  ) => {
    if (!accountId) { onUnlocked(); return; }
    const isLocked = lockMap.get(accountId) ?? false;
    if (!isLocked) {
      onUnlocked();
      return;
    }
    // Need PIN
    setPin("");
    setPending({ accountId, onUnlocked });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending || !pin) return;

    verifyPin.mutate(
      { data: { type: "lock", pin } },
      {
        onSuccess: (data) => {
          if (!data.valid) {
            toast({
              title: "Wrong PIN",
              description: "Incorrect Lock PIN. Try again.",
              variant: "destructive",
            });
            return;
          }
          const cb = pending.onUnlocked;
          setPending(null);
          setPin("");
          cb();
        },
        onError: () =>
          toast({ title: "Verification failed", variant: "destructive" }),
      },
    );
  };

  // Use DialogPortal + DialogOverlay + DialogPrimitive.Content directly
  // so we can set zIndex: 9999 on both — required to appear above the
  // fullscreen player container which has zIndex: 100.
  const LockDialog = (
    <DialogPrimitive.Root
      open={!!pending}
      onOpenChange={(o) => {
        if (!o) { setPending(null); setPin(""); }
      }}
    >
      <DialogPortal>
        <DialogOverlay style={{ zIndex: 9998 }} />
        <DialogPrimitive.Content
          style={{
            position: "fixed",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 9999,
            background: "hsl(var(--background))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 12,
            padding: 24,
            width: "calc(100% - 32px)",
            maxWidth: 380,
            boxShadow: "0 25px 60px rgba(0,0,0,0.7)",
            outline: "none",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 600, color: "hsl(var(--foreground))" }}>
              <ShieldCheck style={{ width: 20, height: 20, color: "hsl(var(--primary))" }} />
              Playlist Locked
            </div>
            <p style={{ fontSize: 14, color: "hsl(var(--muted-foreground))" }}>
              This playlist is protected. Enter the Lock PIN to play content.
            </p>
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Label htmlFor="lock-pin">Lock PIN</Label>
              <Input
                id="lock-pin"
                type="password"
                autoFocus
                placeholder="Enter PIN"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="h-12 bg-secondary/50 text-center tracking-widest text-lg"
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setPending(null); setPin(""); }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!pin || verifyPin.isPending}
                className="px-6"
              >
                {verifyPin.isPending ? "Verifying..." : "Unlock & Play"}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );

  return { checkLock, LockDialog };
}
