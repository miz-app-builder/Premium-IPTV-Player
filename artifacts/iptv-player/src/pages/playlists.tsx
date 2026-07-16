import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useListAccounts, 
  useCreateAccount, 
  useDeleteAccount, 
  useSyncAccount,
  getListAccountsQueryKey,
  getGetDashboardQueryKey
} from "@workspace/api-client-react";
import { Plus, ListVideo, Server, HardDrive, RefreshCw, Trash2, Link as LinkIcon, Lock, User, MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMobileHeaderAction } from "@/components/layout/mobile-header-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { formatDistanceToNow } from "date-fns";

export default function PlaylistsPage() {
  const { data: accounts, isLoading } = useListAccounts();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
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
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      },
      onError: (err: any) => {
        toast({ title: "Sync failed", description: err.error || "Failed to sync account", variant: "destructive" });
      }
    }
  });

  const deleteAccount = useDeleteAccount({
    mutation: {
      onSuccess: () => {
        toast({ title: "Account deleted" });
        setDeleteId(null);
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      }
    }
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-start justify-between gap-4">
        <div className="hidden md:block">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">My Playlists</h1>
          <p className="text-muted-foreground mt-1 text-sm md:text-base">Manage your M3U and Xtream Codes accounts.</p>
        </div>
        <Button onClick={() => setIsAddOpen(true)} className="hidden md:inline-flex shrink-0 shadow-[0_0_15px_rgba(225,29,72,0.3)] hover:shadow-[0_0_25px_rgba(225,29,72,0.5)] transition-all">
          <Plus className="w-4 h-4 mr-2" /> Add Playlist
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-64 rounded-xl bg-secondary/50 animate-pulse" />
          ))}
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
            <div key={account.id} className="group relative bg-card border border-border/50 rounded-2xl overflow-hidden hover:border-primary/50 transition-all duration-300">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-purple-500 opacity-50" />
              
              <div className="p-6">
                <div className="flex justify-between items-start mb-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                      {account.type === 'm3u_url' ? <LinkIcon className="w-6 h-6 text-primary" /> : 
                       account.type === 'xtream' ? <Server className="w-6 h-6 text-primary" /> : 
                       <HardDrive className="w-6 h-6 text-primary" />}
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-foreground">{account.name}</h3>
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
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => syncAccount.mutate({ id: account.id })}>
                        <RefreshCw className="w-4 h-4 mr-2" /> Sync now
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setDeleteId(account.id)} className="text-destructive focus:bg-destructive/10">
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
                <Button 
                  size="sm" 
                  variant="outline" 
                  className="h-8"
                  disabled={syncAccount.isPending}
                  onClick={() => syncAccount.mutate({ id: account.id })}
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-2 ${syncAccount.isPending ? 'animate-spin' : ''}`} />
                  Sync
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AddAccountDialog open={isAddOpen} onOpenChange={setIsAddOpen} />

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
    </div>
  );
}

function AddAccountDialog({ open, onOpenChange }: { open: boolean, onOpenChange: (o: boolean) => void }) {
  const [type, setType] = useState<"m3u_url" | "xtream">("m3u_url");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [serverUrl, setServerUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const createAccount = useCreateAccount({
    mutation: {
      onSuccess: () => {
        toast({ title: "Playlist added successfully", description: "Syncing content... this may take a few minutes." });
        queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        onOpenChange(false);
        // Reset form
        setName(""); setUrl(""); setServerUrl(""); setUsername(""); setPassword("");
      },
      onError: (err: any) => {
        toast({ title: "Failed to add playlist", description: err.error || "An error occurred", variant: "destructive" });
      }
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return toast({ title: "Name is required", variant: "destructive" });
    
    if (type === "m3u_url") {
      if (!url) return toast({ title: "URL is required", variant: "destructive" });
      createAccount.mutate({ data: { name, type, url } });
    } else {
      if (!serverUrl || !username || !password) return toast({ title: "All fields are required for Xtream Codes", variant: "destructive" });
      createAccount.mutate({ data: { name, type, serverUrl, username, password } });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="text-2xl">Add Playlist</DialogTitle>
          <DialogDescription>
            Connect your provider to sync channels and VOD content.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 mt-4">
          <div className="space-y-2">
            <Label>Playlist Type</Label>
            <Select value={type} onValueChange={(v: any) => setType(v)}>
              <SelectTrigger className="h-12 bg-secondary/50">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="m3u_url">M3U Playlist URL</SelectItem>
                <SelectItem value="xtream">Xtream Codes API</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Friendly Name</Label>
            <Input 
              id="name" 
              placeholder="e.g. My Premium IPTV" 
              className="h-12 bg-secondary/50" 
              value={name} 
              onChange={e => setName(e.target.value)} 
            />
          </div>

          {type === "m3u_url" ? (
            <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
              <Label htmlFor="url">Playlist URL (.m3u or .m3u8)</Label>
              <div className="relative">
                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input 
                  id="url" 
                  placeholder="http://domain.com/get.php?username=...&password=...&type=m3u_plus" 
                  className="h-12 pl-11 bg-secondary/50" 
                  value={url} 
                  onChange={e => setUrl(e.target.value)} 
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
              <div className="space-y-2">
                <Label htmlFor="server">Server URL</Label>
                <div className="relative">
                  <Server className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input 
                    id="server" 
                    placeholder="http://domain.com:8080" 
                    className="h-12 pl-11 bg-secondary/50" 
                    value={serverUrl} 
                    onChange={e => setServerUrl(e.target.value)} 
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input 
                      id="username" 
                      placeholder="Username" 
                      className="h-12 pl-11 bg-secondary/50" 
                      value={username} 
                      onChange={e => setUsername(e.target.value)} 
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input 
                      id="password" 
                      type="password" 
                      placeholder="Password" 
                      className="h-12 pl-11 bg-secondary/50" 
                      value={password} 
                      onChange={e => setPassword(e.target.value)} 
                    />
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
