import { useState, useEffect, useRef, useCallback } from "react";
import { Monitor, Lock, Fingerprint } from "lucide-react";
import { Button } from "@/components/ui/button";

// ─── Session helpers ──────────────────────────────────────────────────────────
const SESSION_KEY = "app_unlocked_at";
const BIOMETRIC_CRED_KEY = "vision_biometric_cred";
const BIOMETRIC_ENABLED_KEY = "vision_biometric_enabled";

export function markUnlocked() {
  sessionStorage.setItem(SESSION_KEY, String(Date.now()));
}
export function clearUnlocked() {
  sessionStorage.removeItem(SESSION_KEY);
}
export function isUnlocked(): boolean {
  return !!sessionStorage.getItem(SESSION_KEY);
}

// ─── Biometric helpers ────────────────────────────────────────────────────────
export async function isBiometricAvailable(): Promise<boolean> {
  try {
    if (!window.PublicKeyCredential) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function isBiometricEnabled(): boolean {
  return localStorage.getItem(BIOMETRIC_ENABLED_KEY) === "true";
}

export function isBiometricRegistered(): boolean {
  return !!localStorage.getItem(BIOMETRIC_CRED_KEY);
}

export function clearBiometric() {
  localStorage.removeItem(BIOMETRIC_CRED_KEY);
  localStorage.removeItem(BIOMETRIC_ENABLED_KEY);
}

export async function registerBiometric(): Promise<boolean> {
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: "Vision", id: window.location.hostname },
        user: { id: userId, name: "vision-user", displayName: "Vision User" },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60000,
        attestation: "none",
      },
    }) as PublicKeyCredential | null;
    if (!credential) return false;
    const credId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
    localStorage.setItem(BIOMETRIC_CRED_KEY, credId);
    localStorage.setItem(BIOMETRIC_ENABLED_KEY, "true");
    return true;
  } catch (err) {
    console.warn("Biometric registration failed:", err);
    return false;
  }
}

export async function authenticateWithBiometric(): Promise<boolean> {
  try {
    const credIdBase64 = localStorage.getItem(BIOMETRIC_CRED_KEY);
    if (!credIdBase64) return false;
    const credIdBytes = Uint8Array.from(atob(credIdBase64), c => c.charCodeAt(0));
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [{ type: "public-key", id: credIdBytes }],
        userVerification: "required",
        timeout: 60000,
      },
    });
    return !!assertion;
  } catch (err) {
    console.warn("Biometric auth failed:", err);
    return false;
  }
}

// ─── AppLockGate ──────────────────────────────────────────────────────────────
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

  useEffect(() => {
    if (!appLockEnabled || !hasLockPin) return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        if (!isUnlocked()) setLocked(true);
      } else {
        clearUnlocked();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [appLockEnabled, hasLockPin]);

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
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [showBiometric, setShowBiometric] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Check biometric availability on mount
  useEffect(() => {
    if (isBiometricEnabled() && isBiometricRegistered()) {
      setShowBiometric(true);
      const timer = setTimeout(() => triggerBiometric(), 400);
      return () => clearTimeout(timer);
    }
    setTimeout(() => inputRef.current?.focus(), 100);
    return undefined;
  }, []);

  const triggerError = (msg: string) => {
    setError(msg);
    setShake(true);
    setTimeout(() => setShake(false), 600);
  };

  const triggerBiometric = useCallback(async () => {
    setBiometricLoading(true);
    setError("");
    try {
      const ok = await authenticateWithBiometric();
      if (ok) {
        onUnlock();
      } else {
        triggerError("Biometric not recognised. Use your PIN.");
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    } catch {
      triggerError("Biometric failed. Use your PIN.");
      setTimeout(() => inputRef.current?.focus(), 50);
    } finally {
      setBiometricLoading(false);
    }
  }, [onUnlock]);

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
        triggerError("Incorrect PIN. Try again.");
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    } catch {
      triggerError("Connection error. Try again.");
    } finally {
      setLoading(false);
    }
  }, [pin, loading, onUnlock]);

  const handlePinChange = (val: string) => {
    const numeric = val.replace(/\D/g, "").slice(0, 8);
    setPin(numeric);
    setError("");
  };

  return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-background pointer-events-none" />

      <div className="relative flex flex-col items-center gap-7 px-6 w-full max-w-sm">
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

        {/* PIN dots */}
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

        {/* PIN form */}
        <form onSubmit={handleUnlock} className="w-full space-y-3">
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

        {/* Biometric button */}
        {showBiometric && (
          <div className="flex flex-col items-center gap-2 pt-1">
            <div className="w-px h-4 bg-border/50" />
            <button
              type="button"
              onClick={triggerBiometric}
              disabled={biometricLoading}
              className="flex flex-col items-center gap-2 group disabled:opacity-60"
            >
              <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center transition-all duration-200
                ${biometricLoading
                  ? "border-primary/50 bg-primary/10 scale-95"
                  : "border-border/50 bg-secondary/40 hover:border-primary/60 hover:bg-primary/10 hover:scale-105 active:scale-95"
                }`}
              >
                {biometricLoading ? (
                  <svg className="w-7 h-7 text-primary animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                ) : (
                  <Fingerprint className="w-7 h-7 text-muted-foreground group-hover:text-primary transition-colors" />
                )}
              </div>
              <span className="text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                {biometricLoading ? "Verifying…" : "Use Biometric"}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
