import { useState, useRef, useEffect } from "react";
import { useGetSettings, useUpdateSettings, useVerifyPin, useUpdateAccount, getGetSettingsQueryKey, getListAccountsQueryKey } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import {
  Monitor, Moon, Sun, PlayCircle, HardDrive, Settings2, SkipForward,
  Shield, Lock, EyeOff, KeyRound, CheckCircle2, Trash2, Eye,
  LinkIcon, Server, RefreshCw, Database, Info, Type, Palette,
  Tag, Plus, X, Tv, Film, Clapperboard, LayoutGrid, ChevronDown, Smartphone, Fingerprint,
} from "lucide-react";
import {
  isBiometricAvailable, isBiometricEnabled, isBiometricRegistered,
  registerBiometric, clearBiometric,
} from "@/components/app-lock-screen";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { useSkipDuration, SKIP_OPTIONS } from "@/hooks/use-skip-duration";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";

// ─── Set / Change PIN dialog ──────────────────────────────────────────────────
function SetPinDialog({
  open, onOpenChange, pinType, hasPin, onSet, onRemove, isLoading,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pinType: "lock" | "hide";
  hasPin: boolean;
  onSet: (currentPin: string | null, newPin: string) => void;
  onRemove: (currentPin: string) => void;
  isLoading: boolean;
}) {
  const [step, setStep] = useState<"menu" | "set" | "remove">("menu");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showNew, setShowNew] = useState(false);

  const label = pinType === "lock" ? "Lock PIN" : "Hide PIN";

  function reset() {
    setStep("menu"); setCurrentPin(""); setNewPin(""); setConfirmPin("");
  }

  function handleClose(o: boolean) {
    if (!o) reset();
    onOpenChange(o);
  }

  function handleSet(e: React.FormEvent) {
    e.preventDefault();
    if (newPin.length < 4) return;
    if (newPin !== confirmPin) return;
    onSet(hasPin ? currentPin : null, newPin);
  }

  function handleRemove(e: React.FormEvent) {
    e.preventDefault();
    onRemove(currentPin);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" />
            {label} Settings
          </DialogTitle>
          <DialogDescription>
            {hasPin ? `Change or remove your ${label}.` : `Set up a ${label} to protect playlists.`}
          </DialogDescription>
        </DialogHeader>

        {step === "menu" && (
          <div className="space-y-3 mt-2">
            <Button
              className="w-full justify-start gap-3 h-12"
              variant="outline"
              onClick={() => setStep("set")}
            >
              <KeyRound className="w-4 h-4 text-primary" />
              {hasPin ? "Change PIN" : "Set PIN"}
            </Button>
            {hasPin && (
              <Button
                className="w-full justify-start gap-3 h-12 text-destructive border-destructive/30 hover:bg-destructive/10"
                variant="outline"
                onClick={() => setStep("remove")}
              >
                <Trash2 className="w-4 h-4" /> Remove PIN
              </Button>
            )}
          </div>
        )}

        {step === "set" && (
          <form onSubmit={handleSet} className="space-y-4 mt-2">
            {hasPin && (
              <div className="space-y-1.5">
                <Label>Current PIN</Label>
                <Input
                  type="password"
                  placeholder="Enter current PIN"
                  className="h-11 bg-secondary/50"
                  value={currentPin}
                  onChange={e => setCurrentPin(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>New PIN (min 4 digits)</Label>
              <div className="relative">
                <Input
                  type={showNew ? "text" : "password"}
                  placeholder="Enter new PIN"
                  className="h-11 bg-secondary/50 pr-10"
                  value={newPin}
                  onChange={e => setNewPin(e.target.value)}
                  minLength={4}
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowNew(v => !v)}
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Confirm New PIN</Label>
              <Input
                type="password"
                placeholder="Repeat new PIN"
                className={`h-11 bg-secondary/50 ${confirmPin && confirmPin !== newPin ? "border-destructive" : ""}`}
                value={confirmPin}
                onChange={e => setConfirmPin(e.target.value)}
              />
              {confirmPin && confirmPin !== newPin && (
                <p className="text-xs text-destructive">PINs do not match</p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setStep("menu")}>Back</Button>
              <Button
                type="submit"
                disabled={isLoading || newPin.length < 4 || newPin !== confirmPin || (hasPin && !currentPin)}
              >
                {isLoading ? "Saving..." : "Save PIN"}
              </Button>
            </DialogFooter>
          </form>
        )}

        {step === "remove" && (
          <form onSubmit={handleRemove} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>Current PIN</Label>
              <Input
                type="password"
                placeholder="Enter current PIN to confirm removal"
                className="h-11 bg-secondary/50"
                value={currentPin}
                onChange={e => setCurrentPin(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setStep("menu")}>Back</Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={isLoading || !currentPin}
              >
                {isLoading ? "Removing..." : "Remove PIN"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Collapsible Section ─────────────────────────────────────────────────────
function SettingSection({
  id, openSection, onToggle, icon, iconColor, title, subtitle, children,
}: {
  id: string;
  openSection: string | null;
  onToggle: (id: string) => void;
  icon: React.ReactNode;
  iconColor?: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const isOpen = openSection === id;
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
      <button
        type="button"
        className="w-full px-4 py-4 md:px-6 flex items-center gap-3 bg-secondary/20 hover:bg-secondary/40 transition-colors duration-150 text-left"
        onClick={() => onToggle(id)}
        aria-expanded={isOpen}
      >
        <span className={iconColor}>{icon}</span>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold md:text-lg leading-tight">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{subtitle}</p>}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>
      <div
        ref={contentRef}
        className="grid transition-all duration-300 ease-in-out"
        style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <div className="px-4 py-4 md:px-6 md:py-6 space-y-4 border-t border-border/50">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Settings Page ───────────────────────────────────────────────────────
export default function SettingsPage() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettingsMutation = useUpdateSettings();
  const verifyPin = useVerifyPin();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { setTheme } = useTheme();
  const { skipSeconds, updateSkipSeconds } = useSkipDuration();

  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggleSection = (id: string) => setOpenSection(prev => prev === id ? null : id);

  // ─── Biometric state ─────────────────────────────────────────────────────
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricOn, setBiometricOn] = useState(false);
  const [biometricSaving, setBiometricSaving] = useState(false);
  useEffect(() => {
    isBiometricAvailable().then(supported => {
      setBiometricSupported(supported);
      if (supported) setBiometricOn(isBiometricEnabled() && isBiometricRegistered());
    });
  }, []);
  const handleBiometricToggle = async (checked: boolean) => {
    if (checked) {
      setBiometricSaving(true);
      try {
        const ok = await registerBiometric();
        if (ok) {
          setBiometricOn(true);
          toast({ title: "Biometric unlock enabled ✓" });
        } else {
          toast({ title: "Registration failed", description: "Try again or use PIN only.", variant: "destructive" });
        }
      } catch {
        toast({ title: "Biometric not supported on this device.", variant: "destructive" });
      } finally {
        setBiometricSaving(false);
      }
    } else {
      clearBiometric();
      setBiometricOn(false);
      toast({ title: "Biometric unlock disabled" });
    }
  };
  // ─────────────────────────────────────────────────────────────────────────

  const [lockPinOpen, setLockPinOpen] = useState(false);
  const [hidePinOpen, setHidePinOpen] = useState(false);
  const [pinActionPending, setPinActionPending] = useState<null | { type: "lock" | "hide"; action: "set" | "remove"; newPin?: string }>(null);

  // Show hidden playlists
  const [showHiddenPinDialog, setShowHiddenPinDialog] = useState(false);
  const [showHiddenPin, setShowHiddenPin] = useState("");
  const [hiddenVisible, setHiddenVisible] = useState(false);
  const [unhidingId, setUnhidingId] = useState<number | null>(null);

  // TASK-25: Buffer Size (localStorage)
  const [bufferSize, setBufferSize] = useState<string>(
    () => localStorage.getItem("bufferSize") || "auto"
  );

  // TASK-30: Subtitle style settings (localStorage)
  const [subtitleFontSize, setSubtitleFontSize] = useState<string>(
    () => localStorage.getItem("subtitleFontSize") || "18px"
  );
  const [subtitleColor, setSubtitleColor] = useState<string>(
    () => localStorage.getItem("subtitleColor") || "white"
  );
  const [subtitleBackground, setSubtitleBackground] = useState<string>(
    () => localStorage.getItem("subtitleBackground") || "none"
  );

  // ─── Categories ───────────────────────────────────────────────────────────
  interface Category { id: number; name: string; type: string; color: string | null; isDefault: number; }
  const [catTab, setCatTab] = useState<"channel" | "movie" | "series">("channel");
  const [catName, setCatName] = useState("");
  const [catSaving, setCatSaving] = useState(false);
  const [catDeleting, setCatDeleting] = useState<number | null>(null);

  const { data: categories, refetch: refetchCategories } = useQuery<Category[]>({
    queryKey: ["categories", catTab],
    queryFn: () => fetch(`/api/categories?type=${catTab}`).then(r => r.json()),
  });

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setCatSaving(true);
    try {
      await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: catName.trim(), type: catTab }),
      });
      setCatName("");
      refetchCategories();
      toast({ title: "Category added" });
    } catch { toast({ title: "Failed to add", variant: "destructive" }); }
    finally { setCatSaving(false); }
  };

  const handleDeleteCategory = async (id: number) => {
    setCatDeleting(id);
    try {
      await fetch(`/api/categories/${id}`, { method: "DELETE" });
      refetchCategories();
      toast({ title: "Category deleted" });
    } catch { toast({ title: "Failed to delete", variant: "destructive" }); }
    finally { setCatDeleting(null); }
  };
  // ─────────────────────────────────────────────────────────────────────────

  interface HiddenAccount { id: number; name: string; type: string; url?: string | null; serverUrl?: string | null; channelCount?: number; movieCount?: number; seriesCount?: number; isHidden?: boolean; }

  const { data: hiddenAccounts, refetch: refetchHidden } = useQuery<HiddenAccount[]>({
    queryKey: ["accounts-hidden"],
    queryFn: () => fetch("/api/accounts?includeHidden=true").then(r => r.json()).then((all: HiddenAccount[]) => all.filter(a => a.isHidden)),
    enabled: hiddenVisible,
  });

  const updateAccountMutation = useUpdateAccount({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        refetchHidden();
      }
    }
  });

  const handleUpdate = (updates: any) => {
    if (updates.theme) setTheme(updates.theme);
    updateSettingsMutation.mutate(
      { data: updates },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
          toast({ title: "Settings updated", description: "Your preferences have been saved." });
        }
      }
    );
  };

  const handleSetPin = (pinType: "lock" | "hide") => (currentPin: string | null, newPin: string) => {
    if (currentPin !== null) {
      // Need to verify current pin first
      setPinActionPending({ type: pinType, action: "set", newPin });
      verifyPin.mutate(
        { data: { type: pinType, pin: currentPin } },
        {
          onSuccess: (data) => {
            if (!data.valid) {
              setPinActionPending(null);
              toast({ title: "Wrong PIN", description: "Current PIN is incorrect.", variant: "destructive" });
              return;
            }
            updateSettingsMutation.mutate(
              { data: { [pinType === "lock" ? "lockPin" : "hidePin"]: newPin } },
              {
                onSuccess: () => {
                  setPinActionPending(null);
                  queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
                  toast({ title: `${pinType === "lock" ? "Lock" : "Hide"} PIN updated` });
                  if (pinType === "lock") setLockPinOpen(false);
                  else setHidePinOpen(false);
                }
              }
            );
          }
        }
      );
    } else {
      // No current pin, just set directly
      updateSettingsMutation.mutate(
        { data: { [pinType === "lock" ? "lockPin" : "hidePin"]: newPin } },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
            toast({ title: `${pinType === "lock" ? "Lock" : "Hide"} PIN set successfully` });
            if (pinType === "lock") setLockPinOpen(false);
            else setHidePinOpen(false);
          }
        }
      );
    }
  };

  const handleRemovePin = (pinType: "lock" | "hide") => (currentPin: string) => {
    setPinActionPending({ type: pinType, action: "remove" });
    verifyPin.mutate(
      { data: { type: pinType, pin: currentPin } },
      {
        onSuccess: (data) => {
          if (!data.valid) {
            setPinActionPending(null);
            toast({ title: "Wrong PIN", description: "Current PIN is incorrect.", variant: "destructive" });
            return;
          }
          updateSettingsMutation.mutate(
            { data: { [pinType === "lock" ? "lockPin" : "hidePin"]: null } },
            {
              onSuccess: () => {
                setPinActionPending(null);
                queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
                toast({ title: `${pinType === "lock" ? "Lock" : "Hide"} PIN removed` });
                if (pinType === "lock") setLockPinOpen(false);
                else setHidePinOpen(false);
              }
            }
          );
        }
      }
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-8 animate-in fade-in max-w-3xl">
        <div>
          <div className="h-10 w-48 bg-secondary/50 rounded-lg animate-pulse mb-2" />
          <div className="h-5 w-64 bg-secondary/50 rounded animate-pulse" />
        </div>
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="h-32 bg-secondary/20 rounded-xl border border-border/50 animate-pulse" />
        ))}
      </div>
    );
  }

  const isPinLoading = verifyPin.isPending || updateSettingsMutation.isPending;

  return (
    <div className="max-w-3xl space-y-6 animate-in fade-in duration-500 pb-12">
      <div className="hidden md:block">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Settings</h1>
        <p className="text-muted-foreground mt-1 text-sm">Manage your app preferences and playback experience.</p>
      </div>

      {/* Appearance */}
      <SettingSection id="appearance" openSection={openSection} onToggle={toggleSection} icon={<Monitor className="w-5 h-5 shrink-0" />} iconColor="text-primary" title="Appearance" subtitle="Theme, subtitles, and display preferences.">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Theme</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Select your preferred color interface.</p>
            </div>
            <Select value={settings?.theme || "dark"} onValueChange={(val: any) => handleUpdate({ theme: val })}>
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select theme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark"><div className="flex items-center gap-2"><Moon className="w-4 h-4" /> Dark (Recommended)</div></SelectItem>
                <SelectItem value="light"><div className="flex items-center gap-2"><Sun className="w-4 h-4" /> Light</div></SelectItem>
                <SelectItem value="system"><div className="flex items-center gap-2"><Monitor className="w-4 h-4" /> System</div></SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* TASK-30: Subtitle Style Settings */}
          <Separator className="bg-border/50" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base flex items-center gap-2">
                <Type className="w-4 h-4 text-primary" /> Subtitle Font Size
              </Label>
              <p className="text-xs text-muted-foreground md:text-sm">Size of subtitle text in the player.</p>
            </div>
            <Select
              value={subtitleFontSize}
              onValueChange={(val) => {
                setSubtitleFontSize(val);
                localStorage.setItem("subtitleFontSize", val);
                toast({ title: "Subtitle font size saved" });
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select size" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="14px">Small (14px)</SelectItem>
                <SelectItem value="18px">Medium (18px)</SelectItem>
                <SelectItem value="22px">Large (22px)</SelectItem>
                <SelectItem value="28px">Extra Large (28px)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Separator className="bg-border/50" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base flex items-center gap-2">
                <Palette className="w-4 h-4 text-primary" /> Subtitle Color
              </Label>
              <p className="text-xs text-muted-foreground md:text-sm">Color of subtitle text.</p>
            </div>
            <Select
              value={subtitleColor}
              onValueChange={(val) => {
                setSubtitleColor(val);
                localStorage.setItem("subtitleColor", val);
                toast({ title: "Subtitle color saved" });
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select color" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="white">White</SelectItem>
                <SelectItem value="yellow">Yellow</SelectItem>
                <SelectItem value="green">Green</SelectItem>
                <SelectItem value="cyan">Cyan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Separator className="bg-border/50" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Subtitle Background</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Background style behind subtitle text.</p>
            </div>
            <Select
              value={subtitleBackground}
              onValueChange={(val) => {
                setSubtitleBackground(val);
                localStorage.setItem("subtitleBackground", val);
                toast({ title: "Subtitle background saved" });
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select background" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                <SelectItem value="semi">Semi-transparent black</SelectItem>
                <SelectItem value="solid">Solid black</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SettingSection>

      {/* Playback */}
      <SettingSection id="playback" openSection={openSection} onToggle={toggleSection} icon={<PlayCircle className="w-5 h-5 shrink-0" />} iconColor="text-purple-500" title="Playback" subtitle="Auto-play, quality, skip duration, and buffer settings.">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1 min-w-0">
              <Label className="text-sm font-semibold md:text-base">Auto-play Next Episode</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Automatically start the next episode of a series.</p>
            </div>
            <Switch
              checked={settings?.autoPlay ?? true}
              onCheckedChange={(checked) => handleUpdate({ autoPlay: checked })}
              className="data-[state=checked]:bg-primary shrink-0"
            />
          </div>
          <Separator className="bg-border/50" />
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1 min-w-0">
              <Label className="text-sm font-semibold md:text-base">Hardware Acceleration</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Use GPU for smoother video decoding (requires restart).</p>
            </div>
            <Switch
              checked={settings?.hardwareAcceleration ?? true}
              onCheckedChange={(checked) => handleUpdate({ hardwareAcceleration: checked })}
              className="data-[state=checked]:bg-primary shrink-0"
            />
          </div>
          <Separator className="bg-border/50" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base flex items-center gap-2">
                <SkipForward className="w-4 h-4 text-primary" /> Skip Duration
              </Label>
              <p className="text-xs text-muted-foreground md:text-sm">How many seconds to skip on double-tap or swipe in the player.</p>
            </div>
            <div className="flex gap-2 flex-wrap sm:flex-nowrap">
              {SKIP_OPTIONS.map(sec => (
                <button
                  key={sec}
                  onClick={() => updateSkipSeconds(sec)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: skipSeconds === sec ? "1px solid hsl(var(--primary))" : "1px solid hsl(var(--border))",
                    background: skipSeconds === sec ? "hsl(var(--primary))" : "hsl(var(--secondary) / 0.5)",
                    color: skipSeconds === sec ? "white" : "hsl(var(--foreground))",
                    transition: "all 0.15s",
                  }}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
          <Separator className="bg-border/50" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Default Quality</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Preferred resolution for VOD content.</p>
            </div>
            <Select value={settings?.defaultQuality || "auto"} onValueChange={(val: any) => handleUpdate({ defaultQuality: val })}>
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select quality" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto (Adaptive)</SelectItem>
                <SelectItem value="1080p">1080p (FHD)</SelectItem>
                <SelectItem value="720p">720p (HD)</SelectItem>
                <SelectItem value="480p">480p (SD)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* TASK-25: Buffer Size */}
          <Separator className="bg-border/50" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Buffer Size</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Larger buffers prevent stuttering but may delay startup.</p>
            </div>
            <Select
              value={bufferSize}
              onValueChange={(val) => {
                setBufferSize(val);
                localStorage.setItem("bufferSize", val);
                toast({ title: "Buffer size saved", description: "Will apply on next stream start." });
              }}
            >
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select buffer size" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="small">Small (10s)</SelectItem>
                <SelectItem value="medium">Medium (30s)</SelectItem>
                <SelectItem value="large">Large (60s)</SelectItem>
                <SelectItem value="auto">Auto</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SettingSection>

      {/* Security */}
      <SettingSection id="security" openSection={openSection} onToggle={toggleSection} icon={<Shield className="w-5 h-5 shrink-0" />} iconColor="text-green-500" title="Security" subtitle="Lock PIN, Hide PIN, and hidden playlist management.">
        <div className="space-y-5">

          {/* App Lock */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-primary shrink-0" />
                <Label className="text-sm font-semibold md:text-base">App Lock</Label>
                {settings?.appLockEnabled && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold border border-primary/30">
                    <CheckCircle2 className="w-2.5 h-2.5" /> On
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground md:text-sm">
                {settings?.hasLockPin
                  ? "Require Lock PIN every time the app is opened or returns from background."
                  : "Set a Lock PIN first to enable App Lock."}
              </p>
            </div>
            <Switch
              checked={!!settings?.appLockEnabled}
              disabled={!settings?.hasLockPin}
              onCheckedChange={(checked) => handleUpdate({ appLockEnabled: checked })}
              className="data-[state=checked]:bg-primary shrink-0 mt-0.5"
            />
          </div>

          {/* Biometric Unlock — shown only when App Lock is on and device supports it */}
          {settings?.appLockEnabled && biometricSupported && (
            <>
              <Separator className="bg-border/50" />
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Fingerprint className="w-4 h-4 text-blue-400 shrink-0" />
                    <Label className="text-sm font-semibold md:text-base">Biometric Unlock</Label>
                    {biometricOn && (
                      <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400 text-[10px] font-bold border border-blue-400/30">
                        <CheckCircle2 className="w-2.5 h-2.5" /> On
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground md:text-sm">
                    Use fingerprint or face ID to unlock the app instead of typing your PIN.
                  </p>
                </div>
                {biometricSaving ? (
                  <RefreshCw className="w-5 h-5 animate-spin text-muted-foreground shrink-0 mt-0.5" />
                ) : (
                  <Switch
                    checked={biometricOn}
                    onCheckedChange={handleBiometricToggle}
                    className="data-[state=checked]:bg-blue-500 shrink-0 mt-0.5"
                  />
                )}
              </div>
            </>
          )}

          <Separator className="bg-border/50" />

          {/* Lock PIN */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                <Label className="text-sm font-semibold md:text-base">Lock PIN</Label>
                {settings?.hasLockPin && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-500/15 text-green-500 text-[10px] font-bold border border-green-500/30">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Set
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground md:text-sm">
                Protect playlists with a PIN. Locked playlists require the PIN before playing any content.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-9"
              onClick={() => setLockPinOpen(true)}
            >
              <KeyRound className="w-3.5 h-3.5 mr-1.5" />
              {settings?.hasLockPin ? "Manage" : "Set PIN"}
            </Button>
          </div>

          <Separator className="bg-border/50" />

          {/* Hide PIN */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <EyeOff className="w-4 h-4 text-purple-400 shrink-0" />
                <Label className="text-sm font-semibold md:text-base">Hide PIN</Label>
                {settings?.hasHidePin && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-500/15 text-green-500 text-[10px] font-bold border border-green-500/30">
                    <CheckCircle2 className="w-2.5 h-2.5" /> Set
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground md:text-sm">
                Required to hide or unhide playlists. Hidden playlists disappear completely from all pages, search, and favorites.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-9"
              onClick={() => setHidePinOpen(true)}
            >
              <KeyRound className="w-3.5 h-3.5 mr-1.5" />
              {settings?.hasHidePin ? "Manage" : "Set PIN"}
            </Button>
          </div>

          <Separator className="bg-border/50" />

          {/* Show Hidden Playlists */}
          {settings?.hasHidePin && (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-blue-400 shrink-0" />
                    <Label className="text-sm font-semibold md:text-base">Hidden Playlists</Label>
                  </div>
                  <p className="text-xs text-muted-foreground md:text-sm">
                    Reveal and manage playlists you've hidden. Requires your Hide PIN.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className={`shrink-0 h-9 ${hiddenVisible ? "border-purple-500/50 text-purple-400 hover:bg-purple-500/10" : ""}`}
                  onClick={() => {
                    if (hiddenVisible) { setHiddenVisible(false); }
                    else { setShowHiddenPin(""); setShowHiddenPinDialog(true); }
                  }}
                >
                  {hiddenVisible ? <><EyeOff className="w-3.5 h-3.5 mr-1.5" /> Hide</>
                                : <><Eye className="w-3.5 h-3.5 mr-1.5" /> Show Hidden</>}
                </Button>
              </div>

              {/* Hidden accounts list */}
              {hiddenVisible && (
                <div className="space-y-2 animate-in fade-in duration-200">
                  {!hiddenAccounts || hiddenAccounts.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground text-sm border border-dashed border-border/50 rounded-xl">
                      No hidden playlists
                    </div>
                  ) : hiddenAccounts.map(account => (
                    <div key={account.id} className="flex items-center justify-between gap-3 px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                          {account.type === 'm3u_url' ? <LinkIcon className="w-4 h-4 text-purple-400" /> :
                           account.type === 'xtream' ? <Server className="w-4 h-4 text-purple-400" /> :
                           <HardDrive className="w-4 h-4 text-purple-400" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">{account.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {(account.channelCount || 0) + (account.movieCount || 0) + (account.seriesCount || 0)} items
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0 h-8 text-xs border-purple-500/40 text-purple-400 hover:bg-purple-500/10"
                        disabled={unhidingId === account.id}
                        onClick={() => {
                          setUnhidingId(account.id);
                          updateAccountMutation.mutate(
                            { id: account.id, data: { isHidden: false } },
                            {
                              onSuccess: () => { toast({ title: "Playlist unhidden ✓" }); setUnhidingId(null); },
                              onError: () => setUnhidingId(null),
                            }
                          );
                        }}
                      >
                        {unhidingId === account.id ? <RefreshCw className="w-3 h-3 animate-spin" /> : <><Eye className="w-3 h-3 mr-1" /> Unhide</>}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Info box */}
          {(!settings?.hasLockPin || !settings?.hasHidePin) && (
            <div className="mt-2 p-3 rounded-xl bg-secondary/40 border border-border/50 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Tip:</span> Set both PINs to unlock Lock and Hide features on the Playlists page.
              Use a PIN you can remember — there is no recovery option.
            </div>
          )}
        </div>
      </SettingSection>

      {/* Categories */}
      <SettingSection id="categories" openSection={openSection} onToggle={toggleSection} icon={<Tag className="w-5 h-5 shrink-0" />} iconColor="text-cyan-500" title="Categories" subtitle="Manage custom categories for channels, movies, and series.">
        <div className="space-y-4">
          {/* Tab switcher */}
          <div className="flex gap-1 p-1 bg-secondary/40 rounded-xl w-full">
            {(["channel", "movie", "series"] as const).map(t => {
              const icon = t === "channel" ? <Tv className="w-3.5 h-3.5" /> : t === "movie" ? <Film className="w-3.5 h-3.5" /> : <Clapperboard className="w-3.5 h-3.5" />;
              const label = t === "channel" ? "Channels" : t === "movie" ? "Movies" : "Series";
              return (
                <button
                  key={t}
                  onClick={() => setCatTab(t)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all duration-200 ${catTab === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {icon} {label}
                </button>
              );
            })}
          </div>

          {/* Category list */}
          <div className="space-y-1.5 min-h-[80px]">
            {!categories ? (
              <div className="flex gap-2 flex-wrap pt-1">
                {[1,2,3,4].map(i => <div key={i} className="h-7 w-20 bg-secondary/50 rounded-full animate-pulse" />)}
              </div>
            ) : categories.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground text-sm border border-dashed border-border/50 rounded-xl">
                No categories yet — add one below.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {categories.map(cat => (
                  <div
                    key={cat.id}
                    className="group flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full border text-xs font-semibold transition-all"
                    style={{
                      borderColor: cat.color ? `${cat.color}40` : "hsl(var(--border))",
                      background: cat.color ? `${cat.color}15` : "hsl(var(--secondary) / 0.5)",
                      color: cat.color ?? "hsl(var(--foreground))",
                    }}
                  >
                    {cat.isDefault ? (
                      <span className="text-[9px] uppercase tracking-wider opacity-60 font-bold">default</span>
                    ) : null}
                    {cat.name}
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      disabled={catDeleting === cat.id}
                      className="ml-0.5 w-4 h-4 rounded-full flex items-center justify-center hover:bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50"
                    >
                      {catDeleting === cat.id
                        ? <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                        : <X className="w-2.5 h-2.5" />}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Separator className="bg-border/50" />

          {/* Add category form */}
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <Input
              value={catName}
              onChange={e => setCatName(e.target.value)}
              placeholder={`New ${catTab} category…`}
              className="h-10 bg-secondary/50 flex-1"
              maxLength={40}
            />
            <Button type="submit" size="sm" className="h-10 px-4 shrink-0" disabled={!catName.trim() || catSaving}>
              {catSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <><Plus className="w-4 h-4 mr-1" /> Add</>}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">Default categories are pre-filled and cannot be restored once deleted.</p>
        </div>
      </SettingSection>

      {/* Advanced */}
      <SettingSection id="advanced" openSection={openSection} onToggle={toggleSection} icon={<Settings2 className="w-5 h-5 shrink-0" />} iconColor="text-amber-500" title="Advanced" subtitle="Streaming buffer size and server-side quality settings.">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Streaming Buffer Size</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Larger buffers prevent stuttering but delay startup.</p>
            </div>
            <Select value={settings?.bufferSize || "medium"} onValueChange={(val: any) => handleUpdate({ bufferSize: val })}>
              <SelectTrigger className="w-full sm:w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select buffer size" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="small">Small (Fast Start)</SelectItem>
                <SelectItem value="medium">Medium (Balanced)</SelectItem>
                <SelectItem value="large">Large (Stable)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SettingSection>

      {/* Storage & Cache */}
      <SettingSection id="storage" openSection={openSection} onToggle={toggleSection} icon={<Database className="w-5 h-5 shrink-0" />} iconColor="text-blue-500" title="Storage & Cache" subtitle="Clear cached images, history, and local data.">
        <div className="space-y-4">
          {/* Clear Image Cache */}
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1 min-w-0">
              <Label className="text-sm font-semibold md:text-base">Clear Image Cache</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Remove all cached images and browser storage.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-9 text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={async () => {
                try {
                  if ("caches" in window) {
                    const keys = await caches.keys();
                    await Promise.all(keys.map(key => caches.delete(key)));
                  }
                  toast({ title: "Image cache cleared ✓", description: "All cached images have been removed." });
                } catch {
                  toast({ title: "Cache cleared ✓" });
                }
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Clear
            </Button>
          </div>

          <Separator className="bg-border/50" />

          {/* Clear Watch History */}
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1 min-w-0">
              <Label className="text-sm font-semibold md:text-base">Clear Watch History</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Remove all playback progress and watch history.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-9 text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={async () => {
                try {
                  await fetch("/api/progress", { method: "DELETE" });
                } catch {
                  // ignore network errors, clear local state anyway
                }
                toast({ title: "Watch history cleared ✓", description: "All progress data has been removed." });
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Clear
            </Button>
          </div>

          <Separator className="bg-border/50" />

          {/* Clear Recent Searches */}
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1 min-w-0">
              <Label className="text-sm font-semibold md:text-base">Clear Recent Searches</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Remove your saved search history.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-9 text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => {
                localStorage.removeItem("recentSearches");
                toast({ title: "Recent searches cleared ✓" });
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Clear
            </Button>
          </div>

          <Separator className="bg-border/50" />

          {/* Clear Recent Channels */}
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1 min-w-0">
              <Label className="text-sm font-semibold md:text-base">Clear Recent Channels</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Remove your recently watched channels list.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-9 text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => {
                localStorage.removeItem("recentChannels");
                toast({ title: "Recent channels cleared ✓" });
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Clear
            </Button>
          </div>
        </div>
      </SettingSection>

      <div className="flex justify-end pt-2">
        <Button variant="outline" className="w-full sm:w-auto text-muted-foreground" onClick={() => {
          handleUpdate({ theme: 'dark', autoPlay: true, hardwareAcceleration: true, defaultQuality: 'auto', bufferSize: 'medium' });
        }}>
          Reset to Defaults
        </Button>
      </div>

      {/* TASK-27: About Section */}
      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-4 md:px-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <Info className="w-5 h-5 text-muted-foreground shrink-0" />
          <h2 className="text-base font-bold md:text-lg">About</h2>
        </div>
        <div className="px-4 py-4 md:px-6 md:py-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Monitor className="w-6 h-6 text-primary" />
            </div>
            <div>
              <p className="text-base font-bold">Vision</p>
              <p className="text-xs text-muted-foreground">Version 1.0.0</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">Premium IPTV streaming platform</p>

          <Separator className="bg-border/50" />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Privacy Policy</span>
              <span className="text-xs text-muted-foreground">vision.app/privacy</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Terms of Service</span>
              <span className="text-xs text-muted-foreground">vision.app/terms</span>
            </div>
          </div>

          <Separator className="bg-border/50" />

          <div className="p-3 rounded-xl bg-secondary/40 border border-border/50">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Open Source Licenses:</span> This application uses open source software. A full list of licenses is available in the source distribution.
            </p>
          </div>
        </div>
      </div>

      {/* Lock PIN Dialog */}
      <SetPinDialog
        open={lockPinOpen}
        onOpenChange={setLockPinOpen}
        pinType="lock"
        hasPin={!!settings?.hasLockPin}
        onSet={handleSetPin("lock")}
        onRemove={handleRemovePin("lock")}
        isLoading={isPinLoading}
      />

      {/* Hide PIN Dialog */}
      <SetPinDialog
        open={hidePinOpen}
        onOpenChange={setHidePinOpen}
        pinType="hide"
        hasPin={!!settings?.hasHidePin}
        onSet={handleSetPin("hide")}
        onRemove={handleRemovePin("hide")}
        isLoading={isPinLoading}
      />

      {/* Show Hidden Playlists — PIN gate */}
      <Dialog open={showHiddenPinDialog} onOpenChange={(o) => { if (!o) setShowHiddenPinDialog(false); }}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-purple-400" /> Reveal Hidden Playlists
            </DialogTitle>
            <DialogDescription>Enter your Hide PIN to view and manage hidden playlists.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!showHiddenPin) return;
              verifyPin.mutate(
                { data: { type: "hide", pin: showHiddenPin } },
                {
                  onSuccess: (data) => {
                    if (!data.valid) { toast({ title: "Wrong Hide PIN", variant: "destructive" }); return; }
                    setShowHiddenPinDialog(false);
                    setHiddenVisible(true);
                  }
                }
              );
            }}
            className="space-y-4 mt-2"
          >
            <div className="space-y-2">
              <Label>Hide PIN</Label>
              <input
                type="password"
                autoFocus
                placeholder="Enter Hide PIN"
                value={showHiddenPin}
                onChange={e => setShowHiddenPin(e.target.value)}
                className="w-full h-12 bg-secondary/50 border border-input rounded-md px-4 text-center tracking-widest text-lg focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowHiddenPinDialog(false)}>Cancel</Button>
              <Button type="submit" disabled={!showHiddenPin || verifyPin.isPending} className="px-6">
                {verifyPin.isPending ? "Verifying..." : "Reveal"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
