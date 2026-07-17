import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  Plus, ListVideo, Server, HardDrive, RefreshCw, Trash2,
  Link as LinkIcon, Lock, Unlock, EyeOff, Eye, User, MoreVertical,
  Pencil, ShieldCheck, ChevronDown, ChevronUp, FileText, Upload, Info,
} from "lucide-react";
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
  const [name, setName]           = useState("");
  const [url, setUrl]             = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [username, setUsername]   = useState("");
  const [password, setPassword]   = useState("");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    if (account) {
      setName(account.name ?? "");
      setUrl(account.url ?? "");
      setServerUrl(account.serverUrl ?? "");
      setUsername(account.username ?? "");
      setPassword("");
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account || !name.trim()) return;
    const data: Record<string, unknown> = { name: name.trim() };
    if (account.type === "m3u_url") {
      if (url.trim()) data.url = url.trim();
    } else if (account.type === "xtream") {
      if (serverUrl.trim()) data.serverUrl = serverUrl.trim();
      if (username.trim()) data.username = username.trim();
      if (password)        data.password = password;
    }
    updateAccount.mutate({ id: account.id, data: data as Parameters<typeof updateAccount.mutate>[0]["data"] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="w-5 h-5 text-primary" /> Edit Playlist
          </DialogTitle>
          <DialogDescription>
            {account?.type === "m3u_url" && "M3U URL playlist"}
            {account?.type === "xtream"  && "Xtream Codes playlist"}
            {account?.type === "m3u_file" && "Local file playlist — only the name can be changed"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-1">
          {/* Name — always shown */}
          <div className="space-y-2">
            <Label>Friendly Name</Label>
            <Input className="h-11 bg-secondary/50" value={name} onChange={e => setName(e.target.value)} placeholder="Playlist name" />
          </div>

          {/* M3U URL */}
          {account?.type === "m3u_url" && (
            <div className="space-y-2">
              <Label className="flex items-center gap-2"><LinkIcon className="w-3.5 h-3.5" /> M3U URL</Label>
              <Input className="h-11 bg-secondary/50 font-mono text-sm" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com/playlist.m3u" />
            </div>
          )}

          {/* Xtream credentials */}
          {account?.type === "xtream" && (
            <>
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><Server className="w-3.5 h-3.5" /> Server URL</Label>
                <Input className="h-11 bg-secondary/50 font-mono text-sm" value={serverUrl} onChange={e => setServerUrl(e.target.value)} placeholder="http://server.com:8080" />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><User className="w-3.5 h-3.5" /> Username</Label>
                <Input className="h-11 bg-secondary/50" value={username} onChange={e => setUsername(e.target.value)} placeholder="Username" />
              </div>
              <div className="space-y-2">
                <Label>New Password <span className="text-muted-foreground text-xs">(leave blank to keep current)</span></Label>
                <Input className="h-11 bg-secondary/50" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || updateAccount.isPending}>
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
  return (
    <div className={`group relative bg-card border rounded-2xl overflow-hidden transition-all duration-300 ${account.isLocked ? "border-amber-500/40 hover:border-amber-500/70" : "border-border/50 hover:border-primary/50"}`}>
      <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r opacity-60 ${account.isLocked ? "from-amber-500 to-orange-400" : "from-primary to-purple-500"}`} />

      <div className="p-6">
        <div className="flex justify-between items-start mb-6">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${account.isLocked ? "bg-amber-500/10" : "bg-primary/10"}`}>
              {account.type === 'm3u_url' ? <LinkIcon className={`w-6 h-6 ${account.isLocked ? "text-amber-500" : "text-primary"}`} /> :
               account.type === 'xtream' ? <Server className={`w-6 h-6 ${account.isLocked ? "text-amber-500" : "text-primary"}`} /> :
               <HardDrive className={`w-6 h-6 ${account.isLocked ? "text-amber-500" : "text-primary"}`} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-foreground">{account.name}</h3>
                {account.isLocked && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold uppercase tracking-wider border border-amber-500/30">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
                  {account.type.replace('_', ' ')}
                </span>
                {account.lastSyncedAt && (
                  <span className="text-xs text-muted-foreground">
                    Synced {formatDistanceToNow(new Date(account.lastSyncedAt), { addSuffix: true })}
                  </span>
                )}
              </div>
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => onEdit(account)}>
                <Pencil className="w-4 h-4 mr-2 text-blue-400" /> Edit Name
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onSync(account.id)} disabled={syncingId === account.id}>
                <RefreshCw className={`w-4 h-4 mr-2 text-green-400 ${syncingId === account.id ? "animate-spin" : ""}`} />
                {syncingId === account.id ? "Syncing..." : "Sync Now"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onLock(account)}>
                {account.isLocked
                  ? <><Unlock className="w-4 h-4 mr-2 text-amber-400" /> Unlock Playlist</>
                  : <><Lock className="w-4 h-4 mr-2 text-amber-400" /> Lock Playlist</>}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onHide(account)}>
                <EyeOff className="w-4 h-4 mr-2 text-purple-400" /> Hide Playlist
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onDelete(account.id)} className="text-destructive focus:bg-destructive/10">
                <Trash2 className="w-4 h-4 mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="grid grid-cols-3 gap-4 p-4 rounded-xl bg-secondary/30 border border-border/50">
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-500">{account.channelCount || 0}</div>
            <div className="text-xs text-muted-foreground uppercase font-semibold mt-1">Channels</div>
          </div>
          <div className="text-center border-x border-border/50">
            <div className="text-2xl font-bold text-purple-500">{account.movieCount || 0}</div>
            <div className="text-xs text-muted-foreground uppercase font-semibold mt-1">Movies</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-amber-500">{account.seriesCount || 0}</div>
            <div className="text-xs text-muted-foreground uppercase font-semibold mt-1">Series</div>
          </div>
        </div>
      </div>

      <div className="px-6 py-4 bg-secondary/20 border-t border-border/50 flex justify-between items-center">
        <p className="text-xs font-mono text-muted-foreground truncate max-w-[70%]">
          {account.type === 'm3u_url' ? account.url : account.serverUrl}
        </p>
        <Button size="sm" variant="outline" className="h-8" disabled={syncingId === account.id} onClick={() => onSync(account.id)}>
          <RefreshCw className={`w-3.5 h-3.5 mr-2 ${syncingId === account.id ? 'animate-spin' : ''}`} />
          Sync
        </Button>
      </div>
    </div>
  );
}

// ─── Hidden Playlist Row ──────────────────────────────────────────────────────
function HiddenPlaylistRow({ account, onUnhide, isUnhiding }: { account: Account; onUnhide: (id: number) => void; isUnhiding: boolean }) {
  return (
    <div className="flex items-center justify-between px-5 py-4 bg-card border border-border/50 rounded-xl gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
          {account.type === 'm3u_url' ? <LinkIcon className="w-5 h-5 text-purple-400" /> :
           account.type === 'xtream' ? <Server className="w-5 h-5 text-purple-400" /> :
           <HardDrive className="w-5 h-5 text-purple-400" />}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-foreground truncate">{account.name}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
              {account.type.replace('_', ' ')}
            </span>
            <span className="text-xs text-muted-foreground">
              {(account.channelCount || 0) + (account.movieCount || 0) + (account.seriesCount || 0)} items
            </span>
          </div>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0 border-purple-500/40 text-purple-400 hover:bg-purple-500/10 hover:text-purple-300"
        disabled={isUnhiding}
        onClick={() => onUnhide(account.id)}
      >
        <Eye className="w-3.5 h-3.5 mr-1.5" />
        {isUnhiding ? "Unhiding..." : "Unhide"}
      </Button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function PlaylistsPage() {
  const { data: accounts, isLoading } = useListAccounts();
  const { data: settings } = useGetSettings();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [editAccount, setEditAccount] = useState<Account | null>(null);

  // Lock state
  const [lockPinDialog, setLockPinDialog] = useState<{ id: number; action: "lock" | "unlock" } | null>(null);

  // Hide state (for hiding a visible playlist)
  const [hidePinDialog, setHidePinDialog] = useState<{ id: number; action: "hide" } | null>(null);

  // Show-hidden flow
  const [showHiddenPinDialog, setShowHiddenPinDialog] = useState(false);
  const [hiddenVisible, setHiddenVisible] = useState(false);
  const [unhidingId, setUnhidingId] = useState<number | null>(null);

  // Fetch hidden accounts (only when revealed)
  const { data: hiddenAccounts, refetch: refetchHidden } = useQuery<Account[]>({
    queryKey: ["accounts-hidden"],
    queryFn: () => fetch("/api/accounts?includeHidden=true")
      .then(r => r.json())
      .then((all: Account[]) => all.filter(a => a.isHidden)),
    enabled: hiddenVisible,
  });

  const { setAction, clearAction } = useMobileHeaderAction();

  useEffect(() => {
    setAction(
      <button
        onClick={() => setIsAddOpen(true)}
        className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-[0_0_12px_rgba(225,29,72,0.4)] active:scale-95 transition-transform"
        aria-label="Add Playlist"
      >
        <Plus className="w-4 h-4 text-primary-foreground" />
      </button>
    );
    return () => clearAction();
  }, [setAction, clearAction]);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const syncAccount = useSyncAccount({
    mutation: {
      onSuccess: () => {
        toast({ title: "Sync successful", description: "Your playlist content has been updated." });
        setSyncingId(null);
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      },
      onError: (err: any) => {
        setSyncingId(null);
        toast({ title: "Sync failed", description: err.error || "Failed to sync account", variant: "destructive" });
      }
    }
  });

  const deleteAccount = useDeleteAccount({
    mutation: {
      onSuccess: () => {
        toast({ title: "Playlist deleted" });
        setDeleteId(null);
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      }
    }
  });

  const updateAccount = useUpdateAccount({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        refetchHidden();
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

  // ── Unhide a hidden playlist ──────────────────────────────────────────────
  const handleUnhide = (id: number) => {
    setUnhidingId(id);
    updateAccount.mutate(
      { id, data: { isHidden: false } },
      {
        onSuccess: () => {
          toast({ title: "Playlist unhidden ✓" });
          setUnhidingId(null);
          queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
          refetchHidden();
        },
        onError: () => setUnhidingId(null),
      }
    );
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
            { onSuccess: () => { toast({ title: "Playlist hidden" }); setHidePinDialog(null); refetchHidden(); } }
          );
        }
      }
    );
  };

  // ── Show-hidden PIN confirm ───────────────────────────────────────────────
  const handleShowHiddenPinConfirm = (pin: string) => {
    verifyPin.mutate(
      { data: { type: "hide", pin } },
      {
        onSuccess: (data) => {
          if (!data.valid) { toast({ title: "Wrong Hide PIN", variant: "destructive" }); return; }
          setShowHiddenPinDialog(false);
          setHiddenVisible(true);
        }
      }
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="hidden md:block">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">My Playlists</h1>
          <p className="text-muted-foreground mt-1 text-sm md:text-base">Manage your M3U and Xtream Codes accounts.</p>
        </div>
        <div className="hidden md:flex items-center gap-3">
          {/* Show Hidden button */}
          {settings?.hasHidePin && (
            <Button
              variant="outline"
              onClick={() => {
                if (hiddenVisible) setHiddenVisible(false);
                else setShowHiddenPinDialog(true);
              }}
              className={hiddenVisible ? "border-purple-500/50 text-purple-400 hover:bg-purple-500/10" : ""}
            >
              {hiddenVisible
                ? <><ChevronUp className="w-4 h-4 mr-2" /> Hide Hidden</>
                : <><EyeOff className="w-4 h-4 mr-2" /> Show Hidden</>}
            </Button>
          )}
          <Button onClick={() => setIsAddOpen(true)} className="shrink-0 shadow-[0_0_15px_rgba(225,29,72,0.3)] hover:shadow-[0_0_25px_rgba(225,29,72,0.5)] transition-all">
            <Plus className="w-4 h-4 mr-2" /> Add Playlist
          </Button>
        </div>
      </div>

      {/* Mobile: Show Hidden */}
      {settings?.hasHidePin && (
        <div className="md:hidden">
          <Button
            variant="outline"
            size="sm"
            className={`w-full ${hiddenVisible ? "border-purple-500/50 text-purple-400" : ""}`}
            onClick={() => hiddenVisible ? setHiddenVisible(false) : setShowHiddenPinDialog(true)}
          >
            {hiddenVisible
              ? <><ChevronUp className="w-4 h-4 mr-2" /> Hide Hidden Playlists</>
              : <><EyeOff className="w-4 h-4 mr-2" /> Show Hidden Playlists</>}
          </Button>
        </div>
      )}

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

      {/* Hidden playlists section */}
      {hiddenVisible && (
        <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-border/50" />
            <div className="flex items-center gap-2 text-sm font-semibold text-purple-400">
              <EyeOff className="w-4 h-4" />
              Hidden Playlists
              {hiddenAccounts && hiddenAccounts.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-xs">
                  {hiddenAccounts.length}
                </span>
              )}
            </div>
            <div className="flex-1 h-px bg-border/50" />
          </div>

          {!hiddenAccounts || hiddenAccounts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm border border-dashed border-border/50 rounded-xl">
              No hidden playlists
            </div>
          ) : (
            <div className="space-y-3">
              {hiddenAccounts.map((account) => (
                <HiddenPlaylistRow
                  key={account.id}
                  account={account}
                  onUnhide={handleUnhide}
                  isUnhiding={unhidingId === account.id}
                />
              ))}
            </div>
          )}

          <p className="text-xs text-muted-foreground text-center pb-2">
            Hidden playlists are invisible everywhere else in the app.
          </p>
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

      {/* Show-hidden PIN dialog */}
      <PinDialog
        open={showHiddenPinDialog}
        onOpenChange={setShowHiddenPinDialog}
        title="Show Hidden Playlists"
        description="Enter your Hide PIN to reveal hidden playlists."
        confirmLabel="Reveal"
        isLoading={verifyPin.isPending}
        onConfirm={handleShowHiddenPinConfirm}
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
      onSuccess: () => {
        toast({ title: "Playlist added successfully", description: "Syncing content... this may take a few minutes." });
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        onOpenChange(false);
        setName(""); setUrl(""); setServerUrl(""); setUsername(""); setPassword("");
        setSelectedFile(null); setFileChannelCount(null); setFileError(null);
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
