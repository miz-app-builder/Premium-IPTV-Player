import { useState, useEffect, useRef, useCallback } from "react";
import { Monitor, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

// ─── Session helpers ──────────────────────────────────────────────────────────
const SESSION_KEY = "app_unlocked_at";

export function markUnlocked() {
  sessionStorage.setItem(SESSION_KEY, String(Date.now()));
}

export function clearUnlocked() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function isUnlocked(): boolean {
  return !!sessionStorage.getItem(SESSION_KEY);
}

// ─── AppLockGate ──────────────────────────────────────────────────────────────
// Wraps the entire app — shows lock screen when locked
export function AppLockGate({
  appLockEnabled,
  hasLockPin,
  children,
}: {
  appLockEnabled: boolean;
  hasLockPin: boolean;
  children: React.ReactNode;
}) {
  const [locked, setLocked] = useState(() => {
    if (!appLockEnabled || !hasLockPin) return false;
    return !isUnlocked();
  });

  // Re-lock when tab comes back to foreground
  useEffect(() => {
    if (!appLockEnabled || !hasLockPin) return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        if (!isUnlocked()) setLocked(true);
      } else {
        // Tab hidden → clear session so re-lock on return
        clearUnlocked();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [appLockEnabled, hasLockPin]);

  // If feature toggled on/off at runtime
  useEffect(() => {
    if (!appLockEnabled || !hasLockPin) {
      setLocked(false);
    } else if (!isUnlocked()) {
      setLocked(true);
    }
  }, [appLockEnabled, hasLockPin]);

  if (locked) {
    return (
      <AppLockScreen
        onUnlock={() => {
          markUnlocked();
          setLocked(false);
        }}
      />
    );
  }

  return <>{children}</>;
}

// ─── Lock Screen UI ───────────────────────────────────────────────────────────
function AppLockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 100);
  }, []);

  const handleUnlock = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!pin || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/settings/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "lock", pin }),
      });
      const data = await res.json();
      if (data.valid) {
        onUnlock();
      } else {
        setPin("");
        setError("Incorrect PIN. Try again.");
        setShake(true);
        setTimeout(() => setShake(false), 600);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setLoading(false);
    }
  }, [pin, loading, onUnlock]);

  // Auto-submit when 4+ digits entered via dot input
  const handlePinChange = (val: string) => {
    const numeric = val.replace(/\D/g, "").slice(0, 8);
    setPin(numeric);
    setError("");
  };

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background">
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-background pointer-events-none" />

      <div className="relative flex flex-col items-center gap-8 px-6 w-full max-w-sm">
        {/* App icon */}
        <div className="flex flex-col items-center gap-3">
          <div className="w-20 h-20 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center shadow-lg shadow-primary/10">
            <Monitor className="w-10 h-10 text-primary" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight">Vision</h1>
            <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1.5 justify-center">
              <Lock className="w-3.5 h-3.5" /> App is locked
            </p>
          </div>
        </div>

        {/* PIN dots display */}
        <div className={`flex gap-4 ${shake ? "animate-shake" : ""}`}>
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                i < pin.length
                  ? "bg-primary border-primary scale-110"
                  : "bg-transparent border-muted-foreground/40"
              }`}
            />
          ))}
        </div>

        {/* Hidden actual input */}
        <form onSubmit={handleUnlock} className="w-full space-y-3">
          <div className="relative">
            <input
              ref={inputRef}
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              value={pin}
              onChange={e => handlePinChange(e.target.value)}
              placeholder="Enter PIN"
              className={`w-full h-14 bg-secondary/50 border rounded-2xl px-5 text-center text-xl tracking-[0.4em] font-mono focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all ${
                error ? "border-destructive/60 focus:ring-destructive/30" : "border-border/50"
              }`}
              autoComplete="off"
            />
          </div>

          {error && (
            <p className="text-center text-xs text-destructive font-medium animate-in fade-in">
              {error}
            </p>
          )}

          <Button
            type="submit"
            className="w-full h-12 text-base font-semibold rounded-2xl"
            disabled={!pin || loading}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                Verifying…
              </span>
            ) : "Unlock"}
          </Button>
        </form>
      </div>
    </div>
  );
}
