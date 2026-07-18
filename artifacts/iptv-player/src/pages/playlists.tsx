import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListAccounts,
  useCreateAccount,
  useDeleteAccount,
  useSyncAccount,
  useUpdateAccount,
  useVerifyPin,
  getListAccountsQueryKey,
  getGetDashboardQueryKey,
  useGetSettings,
} from "@workspace/api-client-react";
import {
  getCachedAccounts,
  setCachedAccounts,
  upsertCachedAccount,
  patchCachedAccount,
  removeCachedAccount,
  type CachedAccount,
} from "@/lib/playlist-cache";
import {
  Plus, ListVideo, Server, HardDrive, RefreshCw, Trash2,
  Link as LinkIcon, Lock, Unlock, EyeOff, User, MoreVertical,
  Pencil, ShieldCheck, FileText, Upload, Info, Tv, Film, Clapperboard,
} from "lucide-react";
import { useLocation } from "wouter";
import { checkAccountStreams } from "@/lib/stream-check";
import { Button } from "@/components/ui/button";
import { useMobileHeaderAction } from "@/components/layout/mobile-header-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDistanceToNow } from "date-fns";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Account {
  id: number;
  name: string;
  type: string;
  url?: string | null;
  serverUrl?: string | null;
  username?: string | null;
  lastSyncedAt?: string | null;
  channelCount?: number;
  movieCount?: number;
  seriesCount?: number;
  isLocked?: boolean;
  isHidden?: boolean;
}

// ─── PIN Dialog ───────────────────────────────────────────────────────────────
interface PinDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: (pin: string) => void;
  isLoading?: boolean;
}
function PinDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", onConfirm, isLoading }: PinDialogProps) {
  const [pin, setPin] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setPin(""); setTimeout(() => inputRef.current?.focus(), 100); } }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" /> {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={e => { e.preventDefault(); if (pin) onConfirm(pin); }} className="space-y-4 mt-2">
          <div className="space-y-2">
            <Label htmlFor="pin-input">PIN / Password</Label>
            <Input
              id="pin-input"
              ref={inputRef}
              type="password"
              placeholder="Enter PIN"
              value={pin}
              onChange={e => setPin(e.target.value)}
              className="h-12 bg-secondary/50 text-center tracking-widest text-lg"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!pin || isLoading} className="px-6">
              {isLoading ? "Verifying..." : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Edit Dialog ──────────────────────────────────────────────────────────────
function EditDialog({ open, onOpenChange, account }: { open: boolean; onOpenChange: (o: boolean) => void; account: Account | null }) {
  const [type, setType]           = useState<"m3u_url" | "m3u_file" | "xtream">("m3u_url");
  const [name, setName]           = useState("");
  const [url, setUrl]             = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [username, setUsername]   = useState("");
  const [password, setPassword]   = useState("");
  const [selectedFile, setSelectedFile]         = useState<File | null>(null);
  const [fileChannelCount, setFileChannelCount] = useState<number | null>(null);
  const [fileError, setFileError]               = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    if (account) {
      setType((account.type as "m3u_url" | "m3u_file" | "xtream") ?? "m3u_url");
      setName(account.name ?? "");
      setUrl(account.url ?? "");
      setServerUrl(account.serverUrl ?? "");
      setUsername(account.username ?? "");
      setPassword("");
      setSelectedFile(null);
      setFileChannelCount(null);
      setFileError(null);
    }
  }, [account]);

  const updateAccount = useUpdateAccount({
    mutation: {
      onSuccess: () => {
        toast({ title: "Playlist updated" });
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        onOpenChange(false);
      },
    }
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFileError(null);
    setFileChannelCount(null);
    if (!name) setName(file.name.replace(/\.(m3u8?|txt)$/i, ""));
    const reader = new FileReader();
    reader.onload = (ev) => {
      const count = ((ev.target?.result as string).match(/^#EXTINF/gm) || []).length;
      setFileChannelCount(count);
    };
    reader.onerror = () => setFileError("Failed to read file");
    reader.readAsText(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account || !name.trim()) return;
    const data: Record<string, unknown> = { name: name.trim(), type };

    if (type === "m3u_url") {
      if (!url.trim()) { toast({ title: "URL is required", variant: "destructive" }); return; }
      data.url = url.trim();
      updateAccount.mutate({ id: account.id, data: data as Parameters<typeof updateAccount.mutate>[0]["data"] });
    } else if (type === "m3u_file") {
      if (selectedFile) {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const b64 = btoa(unescape(encodeURIComponent(ev.target?.result as string)));
          data.url = `data:text/plain;base64,${b64}`;
          updateAccount.mutate({ id: account.id, data: data as Parameters<typeof updateAccount.mutate>[0]["data"] });
        };
        reader.onerror = () => toast({ title: "Failed to read file", variant: "destructive" });
        reader.readAsText(selectedFile);
      } else {
        updateAccount.mutate({ id: account.id, data: data as Parameters<typeof updateAccount.mutate>[0]["data"] });
      }
    } else {
      if (!serverUrl.trim() || !username.trim()) { toast({ title: "Server URL and username are required", variant: "destructive" }); return; }
      data.serverUrl = serverUrl.trim();
      data.username  = username.trim();
      if (password) data.password = password;
      updateAccount.mutate({ id: account.id, data: data as Parameters<typeof updateAccount.mutate>[0]["data"] });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="text-2xl">Edit Playlist</DialogTitle>
          <DialogDescription>Update your playlist connection details.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 mt-4">
          {/* Playlist Type — same as Add form */}
          <div className="space-y-2">
            <Label>Playlist Type</Label>
            <Select value={type} onValueChange={(v: any) => { setType(v); setSelectedFile(null); setFileChannelCount(null); setFileError(null); }}>
              <SelectTrigger className="h-12 bg-secondary/50">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="m3u_url">M3U Playlist URL</SelectItem>
                <SelectItem value="m3u_file">Local M3U File</SelectItem>
                <SelectItem value="xtream">Xtream Codes API</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Friendly Name */}
          <div className="space-y-2">
            <Label htmlFor="edit-name">Friendly Name</Label>
            <Input id="edit-name" placeholder="e.g. My Premium IPTV" className="h-12 bg-secondary/50" value={name} onChange={e => setName(e.target.value)} />
          </div>

          {/* M3U URL */}
          {type === "m3u_url" && (
            <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
              <Label htmlFor="edit-url">Playlist URL (.m3u or .m3u8)</Label>
              <div className="relative">
                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input id="edit-url" placeholder="http://domain.com/get.php?..." className="h-12 pl-11 bg-secondary/50" value={url} onChange={e => setUrl(e.target.value)} />
              </div>
            </div>
          )}

          {/* M3U File upload */}
          {type === "m3u_file" && (
            <div className="space-y-3 animate-in fade-in slide-in-from-top-2">
              <Label>M3U File <span className="text-muted-foreground text-xs">(leave blank to keep current)</span></Label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-border/50 hover:border-primary/50 rounded-xl p-6 text-center cursor-pointer transition-colors group"
                style={{ background: "hsl(var(--secondary) / 0.3)" }}
              >
                <input ref={fileInputRef} type="file" accept=".m3u,.m3u8,.txt" className="hidden" onChange={handleFileChange} />
                {selectedFile ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-center gap-2 text-primary">
                      <FileText className="w-5 h-5" />
                      <span className="font-medium text-sm truncate max-w-[280px]">{selectedFile.name}</span>
                    </div>
                    {fileChannelCount !== null && <p className="text-xs text-muted-foreground">{fileChannelCount.toLocaleString()} channels found</p>}
                    {fileError && <p className="text-xs text-destructive">{fileError}</p>}
                    <p className="text-xs text-muted-foreground/60 mt-2">Click to change file</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="w-8 h-8 text-muted-foreground/40 mx-auto group-hover:text-primary/60 transition-colors" />
                    <p className="text-sm font-medium text-muted-foreground">Click to browse or drag & drop</p>
                    <p className="text-xs text-muted-foreground/60">.m3u, .m3u8 files supported</p>
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground/60 flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                File content is stored locally on the server and synced automatically.
              </p>
            </div>
          )}

          {/* Xtream credentials */}
          {type === "xtream" && (
            <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
              <div className="space-y-2">
                <Label htmlFor="edit-server">Server URL</Label>
                <div className="relative">
                  <Server className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input id="edit-server" placeholder="http://domain.com:8080" className="h-12 pl-11 bg-secondary/50" value={serverUrl} onChange={e => setServerUrl(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-username">Username</Label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input id="edit-username" placeholder="Username" className="h-12 pl-11 bg-secondary/50" value={username} onChange={e => setUsername(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-password">Password <span className="text-muted-foreground text-xs">(blank = keep)</span></Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input id="edit-password" type="password" placeholder="••••••••" className="h-12 pl-11 bg-secondary/50" value={password} onChange={e => setPassword(e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || updateAccount.isPending} className="px-8 shadow-[0_0_15px_rgba(225,29,72,0.3)]">
              {updateAccount.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Playlist Card ────────────────────────────────────────────────────────────
function PlaylistCard({
  account,
  syncingId,
  onSync,
  onEdit,
  onLock,
  onHide,
  onDelete,
}: {
  account: Account;
  syncingId: number | null;
  onSync: (id: number) => void;
  onEdit: (account: Account) => void;
  onLock: (account: Account) => void;
  onHide: (account: Account) => void;
  onDelete: (id: number) => void;
}) {
  const [, navigate] = useLocation();
  const locked = account.isLocked;
  const isSyncing = syncingId === account.id;

  const accentFrom = locked ? "from-amber-500" : "from-primary";
  const accentTo   = locked ? "to-orange-400"  : "to-purple-500";
  const iconColor  = locked ? "text-amber-400"  : "text-primary";
  const iconBg     = locked ? "bg-amber-500/10 border-amber-500/20" : "bg-primary/10 border-primary/20";

  const typeIcon =
    account.type === "m3u_url"   ? <LinkIcon className={`w-5 h-5 ${iconColor}`} /> :
    account.type === "xtream"    ? <Server   className={`w-5 h-5 ${iconColor}`} /> :
                                   <HardDrive className={`w-5 h-5 ${iconColor}`} />;

  const typeLabel =
    account.type === "m3u_url" ? "M3U URL" :
    account.type === "xtream"  ? "Xtream"  : "M3U File";

  const stats = [
    { tab: "channels", label: "CH",     count: account.channelCount ?? 0, color: "text-blue-400",   bg: "bg-blue-500/8" },
    { tab: "movies",   label: "Movies", count: account.movieCount   ?? 0, color: "text-purple-400", bg: "bg-purple-500/8" },
    { tab: "series",   label: "Series", count: account.seriesCount  ?? 0, color: "text-amber-400",  bg: "bg-amber-500/8" },
  ];

  return (
    <div className={`group relative rounded-2xl overflow-hidden border transition-all duration-300
      bg-gradient-to-br from-card to-card/60
      ${locked ? "border-amber-500/30 hover:border-amber-500/60 hover:shadow-[0_0_24px_rgba(245,158,11,0.12)]"
               : "border-border/40 hover:border-primary/40 hover:shadow-[0_0_24px_rgba(225,29,72,0.10)]"}`}>

      {/* top gradient bar */}
      <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${accentFrom} ${accentTo} opacity-70`} />

      {/* subtle glow bg */}
      <div className={`absolute -top-10 -right-10 w-32 h-32 rounded-full blur-2xl opacity-[0.06] bg-gradient-to-br ${accentFrom} ${accentTo}`} />

      <div className="relative p-4 flex flex-col gap-3">

        {/* ── Header row ── */}
        <div className="flex items-center gap-3">
          {/* icon */}
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconBg}`}>
            {typeIcon}
          </div>

          {/* name + meta */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-base font-bold text-foreground leading-tight truncate">{account.name}</h3>
              {locked && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/25 text-amber-400 text-[9px] font-bold uppercase tracking-wider">
                  <Lock className="w-2 h-2" /> Locked
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider border
                ${locked ? "bg-amber-500/10 border-amber-500/20 text-amber-400/80"
                         : "bg-primary/10 border-primary/20 text-primary/80"}`}>
                {typeLabel}
              </span>
              {account.lastSyncedAt && (
                <span className="text-[10px] text-muted-foreground/60 flex items-center gap-1">
                  <RefreshCw className="w-2.5 h-2.5" />
                  {formatDistanceToNow(new Date(account.lastSyncedAt), { addSuffix: true })}
                </span>
              )}
            </div>
          </div>

          {/* actions */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onSync(account.id)}
              disabled={isSyncing}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-green-400 hover:bg-green-500/10 border border-transparent hover:border-green-500/20 transition-all active:scale-90 disabled:opacity-40"
              title="Sync"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-green-400" : ""}`} />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary border border-transparent hover:border-border/50 transition-all active:scale-90">
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => onEdit(account)}>
                  <Pencil className="w-4 h-4 mr-2 text-blue-400" /> Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onLock(account)}>
                  {locked
                    ? <><Unlock className="w-4 h-4 mr-2 text-amber-400" /> Unlock</>
                    : <><Lock   className="w-4 h-4 mr-2 text-amber-400" /> Lock</>}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onHide(account)}>
                  <EyeOff className="w-4 h-4 mr-2 text-purple-400" /> Hide
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onDelete(account.id)} className="text-destructive focus:bg-destructive/10">
                  <Trash2 className="w-4 h-4 mr-2" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* ── Stats row ── */}
        <div className="grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <button
              key={s.tab}
              onClick={() => navigate(`/playlists/${account.id}?tab=${s.tab}`)}
              className={`flex flex-col items-center gap-0.5 py-2.5 rounded-xl border border-border/30 hover:border-border/60 ${s.bg} transition-all active:scale-95`}
            >
              <span className={`text-lg font-bold tabular-nums leading-none ${s.color}`}>
                {s.count.toLocaleString()}
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/60">{s.label}</span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function PlaylistsPage() {
  // localStorage-first: show cached data instantly while server fetch runs in background
  const { data: accounts, isLoading } = useListAccounts({
    query: {
      queryKey: getListAccountsQueryKey(),
      placeholderData: () => {
        const cached = getCachedAccounts();
        return cached.length > 0 ? (cached as any) : undefined;
      },
    },
  });
  const { data: settings } = useGetSettings();

  // Whenever server responds with fresh data, persist to localStorage
  useEffect(() => {
    if (accounts && Array.isArray(accounts)) {
      setCachedAccounts(accounts as CachedAccount[]);
    }
  }, [accounts]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [editAccount, setEditAccount] = useState<Account | null>(null);

  // Lock state
  const [lockPinDialog, setLockPinDialog] = useState<{ id: number; action: "lock" | "unlock" } | null>(null);

  // Hide state (for hiding a visible playlist)
  const [hidePinDialog, setHidePinDialog] = useState<{ id: number; action: "hide" } | null>(null);

  const { setAction, clearAction } = useMobileHeaderAction();

  useEffect(() => {
    return () => clearAction();
  }, [clearAction]);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const syncAccount = useSyncAccount({
    mutation: {
      onSuccess: (_data: unknown, variables: { id: number }) => {
        toast({ title: "Sync successful", description: "Your playlist content has been updated." });
        setSyncingId(null);
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        // Background stream health check — force=true so changed streams get re-probed
        checkAccountStreams(variables.id, { force: true }).catch(() => {});
        // localStorage is refreshed via the useEffect when the query re-fetches
      },
      onError: (err: any) => {
        setSyncingId(null);
        toast({ title: "Sync failed", description: err.error || "Failed to sync account", variant: "destructive" });
      }
    }
  });

  const deleteAccount = useDeleteAccount({
    mutation: {
      onSuccess: (_data: unknown, variables: { id: number }) => {
        toast({ title: "Playlist deleted" });
        setDeleteId(null);
        removeCachedAccount(variables.id); // remove from localStorage immediately
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      }
    }
  });

  const updateAccount = useUpdateAccount({
    mutation: {
      onSuccess: (_data: unknown, variables: { id: number; data: any }) => {
        patchCachedAccount(variables.id, variables.data as Partial<CachedAccount>); // update localStorage immediately
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      }
    }
  });

  const verifyPin = useVerifyPin();

  // ── Lock toggle ──────────────────────────────────────────────────────────
  const handleLockDirectly = (account: Account) => {
    if (!settings?.hasLockPin) {
      toast({ title: "No Lock PIN set", description: "Go to Settings → Security to set a Lock PIN first.", variant: "destructive" });
      return;
    }
    if (account.isLocked) {
      setLockPinDialog({ id: account.id, action: "unlock" });
    } else {
      updateAccount.mutate(
        { id: account.id, data: { isLocked: true } },
        { onSuccess: () => toast({ title: "Playlist locked 🔒" }) }
      );
    }
  };

  // ── Hide toggle ──────────────────────────────────────────────────────────
  const handleHideDirectly = (account: Account) => {
    if (!settings?.hasHidePin) {
      toast({ title: "No Hide PIN set", description: "Go to Settings → Security to set a Hide PIN first.", variant: "destructive" });
      return;
    }
    setHidePinDialog({ id: account.id, action: "hide" });
  };

  const handleSync = (id: number) => {
    setSyncingId(id);
    syncAccount.mutate({ id });
  };

  // ── Lock PIN confirm ─────────────────────────────────────────────────────
  const handleLockPinConfirm = (pin: string) => {
    verifyPin.mutate(
      { data: { type: "lock", pin } },
      {
        onSuccess: (data) => {
          if (!data.valid) { toast({ title: "Wrong PIN", variant: "destructive" }); return; }
          const { id, action } = lockPinDialog!;
          updateAccount.mutate(
            { id, data: { isLocked: action === "lock" } },
            { onSuccess: () => { toast({ title: action === "lock" ? "Playlist locked 🔒" : "Playlist unlocked 🔓" }); setLockPinDialog(null); } }
          );
        }
      }
    );
  };

  // ── Hide PIN confirm ─────────────────────────────────────────────────────
  const handleHidePinConfirm = (pin: string) => {
    verifyPin.mutate(
      { data: { type: "hide", pin } },
      {
        onSuccess: (data) => {
          if (!data.valid) { toast({ title: "Wrong PIN", variant: "destructive" }); return; }
          const { id } = hidePinDialog!;
          updateAccount.mutate(
            { id, data: { isHidden: true } },
            { onSuccess: () => { toast({ title: "Playlist hidden" }); setHidePinDialog(null); } }
          );
        }
      }
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="hidden md:flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">My Playlists</h1>
          <p className="text-muted-foreground mt-1 text-sm md:text-base">Manage your M3U and Xtream Codes accounts.</p>
        </div>
        <div className="hidden md:flex items-center gap-3">
          <Button onClick={() => setIsAddOpen(true)} className="shrink-0 shadow-[0_0_15px_rgba(225,29,72,0.3)] hover:shadow-[0_0_25px_rgba(225,29,72,0.5)] transition-all">
            <Plus className="w-4 h-4 mr-2" /> Add Playlist
          </Button>
        </div>
      </div>

      {/* ── Total Summary Bar ── */}
      {!isLoading && accounts && accounts.length > 0 && (() => {
        const totalChannels = accounts.reduce((s, a) => s + (a.channelCount ?? 0), 0);
        const totalMovies   = accounts.reduce((s, a) => s + (a.movieCount ?? 0), 0);
        const totalSeries   = accounts.reduce((s, a) => s + (a.seriesCount ?? 0), 0);
        const summaryStats = [
          { label: "Playlists",  value: accounts.length,  icon: <ListVideo className="w-4 h-4" />,     color: "text-primary",    bg: "bg-primary/10",    border: "border-primary/20"    },
          { label: "Channels",   value: totalChannels,    icon: <Tv className="w-4 h-4" />,            color: "text-blue-400",   bg: "bg-blue-500/10",   border: "border-blue-500/20"   },
          { label: "Movies",     value: totalMovies,      icon: <Film className="w-4 h-4" />,          color: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-500/20" },
          { label: "Series",     value: totalSeries,      icon: <Clapperboard className="w-4 h-4" />, color: "text-amber-400",  bg: "bg-amber-500/10",  border: "border-amber-500/20"  },
        ];
        return (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border/40 bg-card/50 backdrop-blur-sm">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 shrink-0 pr-2 border-r border-border/40">Total</span>
            {summaryStats.map((s, i) => (
              <div key={s.label} className={`flex items-center gap-1.5 ${i < summaryStats.length - 1 ? "pr-2 border-r border-border/40" : ""} flex-1 justify-center`}>
                <span className={`${s.color} opacity-70`}>{s.icon}</span>
                <span className={`text-sm font-bold tabular-nums ${s.color}`}>{s.value.toLocaleString()}</span>
                <span className="text-[10px] text-muted-foreground hidden sm:inline">{s.label}</span>
              </div>
            ))}
            <button
              onClick={() => setIsAddOpen(true)}
              className="shrink-0 ml-1 pl-2 border-l border-border/40 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/90 hover:bg-primary text-primary-foreground text-[11px] font-bold tracking-wide shadow-[0_0_12px_rgba(225,29,72,0.35)] hover:shadow-[0_0_18px_rgba(225,29,72,0.55)] active:scale-95 transition-all duration-150"
              aria-label="Add Playlist"
            >
              <Plus className="w-3 h-3" />
              <span className="hidden sm:inline">Add</span>
            </button>
          </div>
        );
      })()}

      {/* Visible playlists */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => <div key={i} className="h-64 rounded-xl bg-secondary/50 animate-pulse" />)}
        </div>
      ) : !accounts || accounts.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl border border-dashed border-border bg-card/30 mt-8">
          <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
            <ListVideo className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold mb-2">No playlists added yet</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            Connect your IPTV provider by adding an M3U URL or logging in with Xtream Codes to start watching.
          </p>
          <Button onClick={() => setIsAddOpen(true)} variant="outline">
            <Plus className="w-4 h-4 mr-2" /> Add Your First Playlist
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {accounts.map((account) => (
            <PlaylistCard
              key={account.id}
              account={account as Account}
              syncingId={syncingId}
              onSync={handleSync}
              onEdit={setEditAccount}
              onLock={handleLockDirectly}
              onHide={handleHideDirectly}
              onDelete={setDeleteId}
            />
          ))}
        </div>
      )}

      {/* Dialogs */}
      <AddAccountDialog open={isAddOpen} onOpenChange={setIsAddOpen} />
      <EditDialog open={!!editAccount} onOpenChange={(o) => !o && setEditAccount(null)} account={editAccount} />

      {/* Delete confirmation */}
      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Playlist?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the playlist and all its synchronized channels, movies, and series.
              Your watch history and favorites associated with this playlist will also be lost.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteAccount.mutate({ id: deleteId })}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {deleteAccount.isPending ? "Deleting..." : "Delete Playlist"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Lock PIN dialog */}
      <PinDialog
        open={!!lockPinDialog}
        onOpenChange={(o) => { if (!o) setLockPinDialog(null); }}
        title={lockPinDialog?.action === "unlock" ? "Unlock Playlist" : "Lock Playlist"}
        description={lockPinDialog?.action === "unlock"
          ? "Enter your Lock PIN to unlock this playlist."
          : "Enter your Lock PIN to confirm."}
        confirmLabel={lockPinDialog?.action === "unlock" ? "Unlock" : "Lock"}
        isLoading={verifyPin.isPending || updateAccount.isPending}
        onConfirm={handleLockPinConfirm}
      />

      {/* Hide PIN dialog (for hiding a visible playlist) */}
      <PinDialog
        open={!!hidePinDialog}
        onOpenChange={(o) => { if (!o) setHidePinDialog(null); }}
        title="Hide Playlist"
        description="Enter your Hide PIN to confirm. This playlist will be completely hidden from all views."
        confirmLabel="Hide"
        isLoading={verifyPin.isPending || updateAccount.isPending}
        onConfirm={handleHidePinConfirm}
      />

    </div>
  );
}

// ─── Add Account Dialog ───────────────────────────────────────────────────────
function AddAccountDialog({ open, onOpenChange }: { open: boolean, onOpenChange: (o: boolean) => void }) {
  const [type, setType] = useState<"m3u_url" | "m3u_file" | "xtream">("m3u_url");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileChannelCount, setFileChannelCount] = useState<number | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createAccount = useCreateAccount({
    mutation: {
      onSuccess: (data: any) => {
        toast({ title: "Playlist added successfully", description: "Syncing content... this may take a few minutes." });
        // Save to localStorage immediately so it appears instantly on re-visit
        if (data?.id) {
          upsertCachedAccount({
            id: data.id,
            name: data.name,
            type: data.type,
            url: data.url ?? null,
            serverUrl: data.serverUrl ?? null,
            username: data.username ?? null,
            lastSyncedAt: data.lastSyncedAt ?? null,
            channelCount: data.channelCount ?? 0,
            movieCount: data.movieCount ?? 0,
            seriesCount: data.seriesCount ?? 0,
            isLocked: data.isLocked ?? false,
            isHidden: data.isHidden ?? false,
            createdAt: data.createdAt ?? new Date().toISOString(),
          });
        }
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        onOpenChange(false);
        setName(""); setUrl(""); setServerUrl(""); setUsername(""); setPassword("");
        setSelectedFile(null); setFileChannelCount(null); setFileError(null);
        // Trigger background stream check after giving the server time to sync content
        if (data?.id) {
          setTimeout(() => {
            checkAccountStreams(data.id, { force: false }).catch(() => {});
          }, 8000);
        }
      },
      onError: (err: any) => {
        toast({ title: "Failed to add playlist", description: err.error || "An error occurred", variant: "destructive" });
      }
    }
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFileError(null);
    setFileChannelCount(null);
    // Auto-fill name from filename if not set
    if (!name) setName(file.name.replace(/\.(m3u8?|txt)$/i, ""));
    // Preview: count channels
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const count = (text.match(/^#EXTINF/gm) || []).length;
      setFileChannelCount(count);
    };
    reader.onerror = () => setFileError("Failed to read file");
    reader.readAsText(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) { toast({ title: "Name is required", variant: "destructive" }); return; }

    if (type === "m3u_url") {
      if (!url) { toast({ title: "URL is required", variant: "destructive" }); return; }
      createAccount.mutate({ data: { name, type: "m3u_url", url } });
    } else if (type === "m3u_file") {
      if (!selectedFile) { toast({ title: "Please select an M3U file", variant: "destructive" }); return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = ev.target?.result as string;
        const b64 = btoa(unescape(encodeURIComponent(text)));
        const dataUrl = `data:text/plain;base64,${b64}`;
        createAccount.mutate({ data: { name, type: "m3u_url", url: dataUrl } });
      };
      reader.onerror = () => toast({ title: "Failed to read file", variant: "destructive" });
      reader.readAsText(selectedFile);
    } else {
      if (!serverUrl || !username || !password) { toast({ title: "All fields are required for Xtream Codes", variant: "destructive" }); return; }
      createAccount.mutate({ data: { name, type: "xtream", serverUrl, username, password } });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="text-2xl">Add Playlist</DialogTitle>
          <DialogDescription>Connect your provider to sync channels and VOD content.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6 mt-4">
          <div className="space-y-2">
            <Label>Playlist Type</Label>
            <Select value={type} onValueChange={(v: any) => { setType(v); setSelectedFile(null); setFileChannelCount(null); setFileError(null); }}>
              <SelectTrigger className="h-12 bg-secondary/50">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="m3u_url">M3U Playlist URL</SelectItem>
                <SelectItem value="m3u_file">Local M3U File</SelectItem>
                <SelectItem value="xtream">Xtream Codes API</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Friendly Name</Label>
            <Input id="name" placeholder="e.g. My Premium IPTV" className="h-12 bg-secondary/50" value={name} onChange={e => setName(e.target.value)} />
          </div>
          {type === "m3u_url" ? (
            <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
              <Label htmlFor="url">Playlist URL (.m3u or .m3u8)</Label>
              <div className="relative">
                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input id="url" placeholder="http://domain.com/get.php?..." className="h-12 pl-11 bg-secondary/50" value={url} onChange={e => setUrl(e.target.value)} />
              </div>
            </div>
          ) : type === "m3u_file" ? (
            <div className="space-y-3 animate-in fade-in slide-in-from-top-2">
              <Label>M3U File</Label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-border/50 hover:border-primary/50 rounded-xl p-6 text-center cursor-pointer transition-colors group"
                style={{ background: "hsl(var(--secondary) / 0.3)" }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  className="hidden"
                  onChange={handleFileChange}
                />
                {selectedFile ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-center gap-2 text-primary">
                      <FileText className="w-5 h-5" />
                      <span className="font-medium text-sm truncate max-w-[280px]">{selectedFile.name}</span>
                    </div>
                    {fileChannelCount !== null && (
                      <p className="text-xs text-muted-foreground">{fileChannelCount.toLocaleString()} channels found</p>
                    )}
                    {fileError && <p className="text-xs text-destructive">{fileError}</p>}
                    <p className="text-xs text-muted-foreground/60 mt-2">Click to change file</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="w-8 h-8 text-muted-foreground/40 mx-auto group-hover:text-primary/60 transition-colors" />
                    <p className="text-sm font-medium text-muted-foreground">Click to browse or drag & drop</p>
                    <p className="text-xs text-muted-foreground/60">.m3u, .m3u8 files supported</p>
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground/60 flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                File content is stored locally on the server and synced automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
              <div className="space-y-2">
                <Label htmlFor="server">Server URL</Label>
                <div className="relative">
                  <Server className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input id="server" placeholder="http://domain.com:8080" className="h-12 pl-11 bg-secondary/50" value={serverUrl} onChange={e => setServerUrl(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input id="username" placeholder="Username" className="h-12 pl-11 bg-secondary/50" value={username} onChange={e => setUsername(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input id="password" type="password" placeholder="Password" className="h-12 pl-11 bg-secondary/50" value={password} onChange={e => setPassword(e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={createAccount.isPending} className="px-8 shadow-[0_0_15px_rgba(225,29,72,0.3)]">
              {createAccount.isPending ? "Adding..." : "Add Playlist"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
