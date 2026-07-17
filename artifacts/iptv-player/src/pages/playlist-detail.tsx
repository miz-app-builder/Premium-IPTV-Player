import { useState, useMemo } from "react";
import { useParams, useSearch, useLocation } from "wouter";
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query";
import {
  useListChannels,
  useListMovies,
  useListSeries,
  getListChannelsQueryKey,
  getListMoviesQueryKey,
  getListSeriesQueryKey,
  getListAccountsQueryKey,
} from "@workspace/api-client-react";
import {
  ArrowLeft, Search, Tv, Film, Clapperboard, Trash2,
  ChevronDown, X, Play, Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

// ─── Types ────────────────────────────────────────────────────────────────────
type Tab = "channels" | "movies" | "series";

interface Account {
  id: number;
  name: string;
  type: string;
  channelCount?: number;
  movieCount?: number;
  seriesCount?: number;
  lastSyncedAt?: string | null;
}

// ─── Edit hooks ───────────────────────────────────────────────────────────────
function useEditChannel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ id, name, groupTitle }: { id: number; name: string; groupTitle: string }) =>
      fetch(`/api/channels/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, groupTitle: groupTitle || null }),
      }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
      toast({ title: "Channel updated" });
    },
    onError: () => toast({ title: "Failed to update", variant: "destructive" }),
  });
}
function useEditMovie() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ id, name, category }: { id: number; name: string; category: string }) =>
      fetch(`/api/movies/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category: category || null }),
      }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
      toast({ title: "Movie updated" });
    },
    onError: () => toast({ title: "Failed to update", variant: "destructive" }),
  });
}
function useEditSeries() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: ({ id, name, category }: { id: number; name: string; category: string }) =>
      fetch(`/api/series/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category: category || null }),
      }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
      toast({ title: "Series updated" });
    },
    onError: () => toast({ title: "Failed to update", variant: "destructive" }),
  });
}

// ─── Delete hooks (raw fetch — no OpenAPI spec for these yet) ─────────────────
function useDeleteChannel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (id: number) =>
      fetch(`/api/channels/${id}`, { method: "DELETE" }).then(r => { if (!r.ok && r.status !== 204) throw new Error(); }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({ title: "Channel deleted" });
    },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });
}
function useDeleteMovie() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (id: number) =>
      fetch(`/api/movies/${id}`, { method: "DELETE" }).then(r => { if (!r.ok && r.status !== 204) throw new Error(); }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({ title: "Movie deleted" });
    },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });
}
function useDeleteSeries() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (id: number) =>
      fetch(`/api/series/${id}`, { method: "DELETE" }).then(r => { if (!r.ok && r.status !== 204) throw new Error(); }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({ title: "Series deleted" });
    },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });
}

// ─── Edit Item Dialog ─────────────────────────────────────────────────────────
interface EditItem { id: number; name: string; subtitle: string; }

function EditItemDialog({
  open, onOpenChange, item, categoryLabel, onSave, isPending,
}: {
  open: boolean; onOpenChange: (o: boolean) => void;
  item: EditItem | null; categoryLabel: string;
  onSave: (id: number, name: string, category: string) => void;
  isPending: boolean;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");

  // Sync when item changes
  useState(() => { if (item) { setName(item.name); setCategory(item.subtitle); } });
  // Reset on open
  const handleOpen = (o: boolean) => {
    if (o && item) { setName(item.name); setCategory(item.subtitle); }
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-primary" /> Edit Item
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={e => { e.preventDefault(); if (item && name.trim()) onSave(item.id, name.trim(), category.trim()); }}
          className="space-y-4 mt-1"
        >
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              className="h-11 bg-secondary/50"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Enter name"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label>{categoryLabel}</Label>
            <Input
              className="h-11 bg-secondary/50"
              value={category}
              onChange={e => setCategory(e.target.value)}
              placeholder={`Enter ${categoryLabel.toLowerCase()}`}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || isPending}>
              {isPending ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Item Row ─────────────────────────────────────────────────────────────────
function ItemRow({
  id, name, subtitle, imageUrl, onEdit, onDelete, onPlay,
}: {
  id: number; name: string; subtitle?: string; imageUrl?: string | null;
  onEdit: (item: EditItem) => void;
  onDelete: (id: number) => void;
  onPlay?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/40 rounded-xl transition-colors group">
      {/* Thumbnail / icon */}
      <div className="w-10 h-10 rounded-lg bg-secondary/60 shrink-0 overflow-hidden flex items-center justify-center">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
        ) : (
          <div className="w-4 h-4 rounded-full bg-primary/30" />
        )}
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate leading-tight">{name}</p>
        {subtitle && <p className="text-xs text-muted-foreground truncate mt-0.5">{subtitle}</p>}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        {onPlay && (
          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={onPlay}>
            <Play className="w-3.5 h-3.5" />
          </Button>
        )}
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-muted-foreground hover:text-blue-400 hover:bg-blue-400/10"
          onClick={() => onEdit({ id, name, subtitle: subtitle ?? "" })}
        >
          <Pencil className="w-3.5 h-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          onClick={() => onDelete(id)}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

// ─── Tab Content ──────────────────────────────────────────────────────────────
const PAGE_SIZE = 50;

function ChannelsTab({ accountId }: { accountId: number }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editItem, setEditItem] = useState<EditItem | null>(null);
  const [, navigate] = useLocation();
  const deleteChannel = useDeleteChannel();
  const editChannel = useEditChannel();

  const { data, isLoading } = useListChannels({
    accountId, search: search || undefined, limit, offset: 0,
  } as any, { query: { queryKey: [...getListChannelsQueryKey(), accountId, search, limit] } });

  const items = (data as any)?.items ?? [];
  const total = (data as any)?.total ?? 0;

  return (
    <div className="space-y-3">
      <SearchBar value={search} onChange={v => { setSearch(v); setLimit(PAGE_SIZE); }} />
      {isLoading ? <LoadingRows /> : items.length === 0 ? (
        <Empty icon={<Tv className="w-8 h-8" />} label="No channels found" />
      ) : (
        <div className="space-y-0.5">
          {items.map((ch: any) => (
            <ItemRow
              key={ch.id}
              id={ch.id}
              name={ch.name}
              subtitle={ch.groupTitle ?? undefined}
              imageUrl={ch.logoUrl}
              onEdit={setEditItem}
              onDelete={setDeleteId}
              onPlay={() => navigate(`/player?channelId=${ch.id}`)}
            />
          ))}
          {items.length < total && (
            <LoadMore shown={items.length} total={total} onLoad={() => setLimit(l => l + PAGE_SIZE)} />
          )}
        </div>
      )}
      <EditItemDialog
        open={!!editItem}
        onOpenChange={o => { if (!o) setEditItem(null); }}
        item={editItem}
        categoryLabel="Group / Category"
        onSave={(id, name, category) => {
          editChannel.mutate({ id, name, groupTitle: category }, { onSuccess: () => setEditItem(null) });
        }}
        isPending={editChannel.isPending}
      />
      <ConfirmDelete
        open={deleteId !== null}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => { deleteChannel.mutate(deleteId!); setDeleteId(null); }}
        isPending={deleteChannel.isPending}
      />
    </div>
  );
}

function MoviesTab({ accountId }: { accountId: number }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editItem, setEditItem] = useState<EditItem | null>(null);
  const [, navigate] = useLocation();
  const deleteMovie = useDeleteMovie();
  const editMovie = useEditMovie();

  const { data, isLoading } = useListMovies({
    accountId, search: search || undefined, limit, offset: 0,
  } as any, { query: { queryKey: [...getListMoviesQueryKey(), accountId, search, limit] } });

  const items = (data as any)?.items ?? [];
  const total = (data as any)?.total ?? 0;

  return (
    <div className="space-y-3">
      <SearchBar value={search} onChange={v => { setSearch(v); setLimit(PAGE_SIZE); }} />
      {isLoading ? <LoadingRows /> : items.length === 0 ? (
        <Empty icon={<Film className="w-8 h-8" />} label="No movies found" />
      ) : (
        <div className="space-y-0.5">
          {items.map((m: any) => (
            <ItemRow
              key={m.id}
              id={m.id}
              name={m.name}
              subtitle={m.category ?? undefined}
              imageUrl={m.posterUrl}
              onEdit={setEditItem}
              onDelete={setDeleteId}
              onPlay={() => navigate(`/player?movieId=${m.id}`)}
            />
          ))}
          {items.length < total && (
            <LoadMore shown={items.length} total={total} onLoad={() => setLimit(l => l + PAGE_SIZE)} />
          )}
        </div>
      )}
      <EditItemDialog
        open={!!editItem}
        onOpenChange={o => { if (!o) setEditItem(null); }}
        item={editItem}
        categoryLabel="Category"
        onSave={(id, name, category) => {
          editMovie.mutate({ id, name, category }, { onSuccess: () => setEditItem(null) });
        }}
        isPending={editMovie.isPending}
      />
      <ConfirmDelete
        open={deleteId !== null}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => { deleteMovie.mutate(deleteId!); setDeleteId(null); }}
        isPending={deleteMovie.isPending}
      />
    </div>
  );
}

function SeriesTab({ accountId }: { accountId: number }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editItem, setEditItem] = useState<EditItem | null>(null);
  const [, navigate] = useLocation();
  const deleteSeries = useDeleteSeries();
  const editSeries = useEditSeries();

  const { data, isLoading } = useListSeries({
    accountId, search: search || undefined, limit, offset: 0,
  } as any, { query: { queryKey: [...getListSeriesQueryKey(), accountId, search, limit] } });

  const items = (data as any)?.items ?? [];
  const total = (data as any)?.total ?? 0;

  return (
    <div className="space-y-3">
      <SearchBar value={search} onChange={v => { setSearch(v); setLimit(PAGE_SIZE); }} />
      {isLoading ? <LoadingRows /> : items.length === 0 ? (
        <Empty icon={<Clapperboard className="w-8 h-8" />} label="No series found" />
      ) : (
        <div className="space-y-0.5">
          {items.map((s: any) => (
            <ItemRow
              key={s.id}
              id={s.id}
              name={s.name}
              subtitle={s.category ?? undefined}
              imageUrl={s.posterUrl}
              onEdit={setEditItem}
              onDelete={setDeleteId}
              onPlay={() => navigate(`/series/${s.id}`)}
            />
          ))}
          {items.length < total && (
            <LoadMore shown={items.length} total={total} onLoad={() => setLimit(l => l + PAGE_SIZE)} />
          )}
        </div>
      )}
      <EditItemDialog
        open={!!editItem}
        onOpenChange={o => { if (!o) setEditItem(null); }}
        item={editItem}
        categoryLabel="Category"
        onSave={(id, name, category) => {
          editSeries.mutate({ id, name, category }, { onSuccess: () => setEditItem(null) });
        }}
        isPending={editSeries.isPending}
      />
      <ConfirmDelete
        open={deleteId !== null}
        onCancel={() => setDeleteId(null)}
        onConfirm={() => { deleteSeries.mutate(deleteId!); setDeleteId(null); }}
        isPending={deleteSeries.isPending}
      />
    </div>
  );
}

// ─── Small helpers ────────────────────────────────────────────────────────────
function SearchBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <Input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="Search..."
        className="pl-9 pr-9 h-10 bg-secondary/50"
      />
      {value && (
        <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => onChange("")}>
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-2 pt-1">
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <div className="w-10 h-10 rounded-lg bg-secondary/60 animate-pulse shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 bg-secondary/60 rounded animate-pulse w-2/3" />
            <div className="h-3 bg-secondary/40 rounded animate-pulse w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Empty({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
      <div className="opacity-30">{icon}</div>
      <p className="text-sm">{label}</p>
    </div>
  );
}

function LoadMore({ shown, total, onLoad }: { shown: number; total: number; onLoad: () => void }) {
  return (
    <div className="pt-4 pb-2 flex flex-col items-center gap-2">
      <p className="text-xs text-muted-foreground">Showing {shown} of {total.toLocaleString()}</p>
      <Button variant="outline" size="sm" onClick={onLoad}>
        <ChevronDown className="w-4 h-4 mr-2" /> Load More
      </Button>
    </div>
  );
}

function ConfirmDelete({ open, onCancel, onConfirm, isPending }: {
  open: boolean; onCancel: () => void; onConfirm: () => void; isPending: boolean;
}) {
  return (
    <AlertDialog open={open} onOpenChange={o => { if (!o) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this item?</AlertDialogTitle>
          <AlertDialogDescription>This item will be permanently removed from the playlist. You can re-sync the playlist to restore it.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={isPending}
            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
          >
            {isPending ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function PlaylistDetailPage() {
  const params = useParams<{ id: string }>();
  const searchStr = useSearch();
  const [, navigate] = useLocation();

  const accountId = Number(params.id);
  const urlParams = new URLSearchParams(searchStr);
  const tabFromUrl = (urlParams.get("tab") ?? "channels") as Tab;

  // Fetch account info
  const { data: accounts } = useQuery<Account[]>({
    queryKey: ["accounts-all"],
    queryFn: () => fetch("/api/accounts").then(r => r.json()),
  });
  const account = accounts?.find(a => a.id === accountId);

  const setTab = (tab: Tab) => navigate(`/playlists/${accountId}?tab=${tab}`, { replace: true });

  const tabs: { key: Tab; label: string; icon: React.ReactNode; count: number; color: string }[] = [
    { key: "channels", label: "Channels", icon: <Tv className="w-4 h-4" />, count: account?.channelCount ?? 0, color: "text-blue-500" },
    { key: "movies",   label: "Movies",   icon: <Film className="w-4 h-4" />, count: account?.movieCount ?? 0,   color: "text-purple-500" },
    { key: "series",   label: "Series",   icon: <Clapperboard className="w-4 h-4" />, count: account?.seriesCount ?? 0, color: "text-amber-500" },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => navigate("/playlists")}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold truncate">
            {account?.name ?? "Playlist"}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            <span className="uppercase font-semibold">{account?.type?.replace("_", " ")}</span>
            {account?.lastSyncedAt && (
              <> · Last synced {new Date(account.lastSyncedAt).toLocaleDateString()}</>
            )}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-3">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setTab(tab.key)}
            className={`flex flex-col items-center gap-1.5 py-4 px-3 rounded-xl border transition-all duration-200 ${
              tabFromUrl === tab.key
                ? "bg-primary/10 border-primary/40 shadow-[0_0_12px_rgba(225,29,72,0.15)]"
                : "bg-card border-border/50 hover:border-border hover:bg-secondary/40"
            }`}
          >
            <div className={`${tabFromUrl === tab.key ? "text-primary" : "text-muted-foreground"} transition-colors`}>
              {tab.icon}
            </div>
            <div className={`text-2xl font-bold ${tabFromUrl === tab.key ? tab.color : "text-foreground"}`}>
              {tab.count.toLocaleString()}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {tab.label}
            </div>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden">
        <div className="p-4">
          {tabFromUrl === "channels" && <ChannelsTab accountId={accountId} />}
          {tabFromUrl === "movies"   && <MoviesTab   accountId={accountId} />}
          {tabFromUrl === "series"   && <SeriesTab   accountId={accountId} />}
        </div>
      </div>
    </div>
  );
}
