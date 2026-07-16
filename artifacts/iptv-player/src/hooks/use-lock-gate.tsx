import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useVerifyPin } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { ShieldCheck } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ─── sessionStorage helpers ───────────────────────────────────────────────────
const SESSION_KEY = "unlockedAccountIds";

function getUnlocked(): Set<number> {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return new Set(raw ? (JSON.parse(raw) as number[]) : []);
  } catch {
    return new Set();
  }
}

function markUnlocked(id: number) {
  const s = getUnlocked();
  s.add(id);
  sessionStorage.setItem(SESSION_KEY, JSON.stringify([...s]));
}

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
 * If the account is locked but was already unlocked this session, fires immediately.
 * Otherwise shows a PIN dialog; on success marks the account unlocked for the session.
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
    if (!isLocked || getUnlocked().has(accountId)) {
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
          markUnlocked(pending.accountId);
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

  const LockDialog = (
    <Dialog
      open={!!pending}
      onOpenChange={(o) => {
        if (!o) { setPending(null); setPin(""); }
      }}
    >
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-500" />
            Playlist Locked
          </DialogTitle>
          <DialogDescription>
            This playlist is protected. Enter the Lock PIN to play content.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="space-y-2">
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
          <DialogFooter>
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
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  return { checkLock, LockDialog };
}
