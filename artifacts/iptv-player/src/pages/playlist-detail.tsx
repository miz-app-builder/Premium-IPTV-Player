import { useState, useEffect, useMemo, useRef } from "react";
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
  ChevronDown, X, Play, Pencil, Plus, Tag, Link as LinkIcon, Image as ImageIcon,
  Youtube, MoreVertical,
} from "lucide-react";
import { detectUrlType, urlTypeLabel, urlTypeBadgeClass } from "@/lib/url-type";
import { getStreamStatus, runStreamChecks, STREAM_CHECKS_UPDATED } from "@/lib/stream-check";
import { ImageUrlOrUpload } from "@/components/image-url-or-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// ─── Types ────────────────────────────────────────────────────────────────────
type Tab = "channels" | "movies" | "series";
type ItemType = "channel" | "movie" | "series";

interface Category { id: number; name: string; type: string; color: string | null; isDefault: number; }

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
    mutationFn: ({ id, name, groupTitle, streamUrl, logoUrl }: { id: number; name: string; groupTitle: string; streamUrl?: string; logoUrl?: string }) =>
      fetch(`/api/channels/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, groupTitle: groupTitle || null, logoUrl: logoUrl ?? null, ...(streamUrl ? { streamUrl } : {}) }),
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
    mutationFn: ({ id, name, category, streamUrl, posterUrl, description }: { id: number; name: string; category: string; streamUrl?: string; posterUrl?: string; description?: string }) =>
      fetch(`/api/movies/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category: category || null, streamUrl: streamUrl || null, posterUrl: posterUrl ?? null, description: description ?? null }),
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
    mutationFn: ({ id, name, category, streamUrl, posterUrl, description }: { id: number; name: string; category: string; streamUrl?: string; posterUrl?: string; description?: string }) =>
      fetch(`/api/series/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category: category || null, streamUrl: streamUrl || null, posterUrl: posterUrl ?? null, description: description ?? null }),
      }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
      toast({ title: "Series updated" });
    },
    onError: () => toast({ title: "Failed to update", variant: "destructive" }),
  });
}

// ─── Add hooks ────────────────────────────────────────────────────────────────
function useAddChannel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { accountId: number; name: string; streamUrl: string; groupTitle?: string; logoUrl?: string }) =>
      fetch(`/api/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({ title: "Channel added" });
    },
    onError: () => toast({ title: "Failed to add channel", variant: "destructive" }),
  });
}
function useAddMovie() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { accountId: number; name: string; streamUrl?: string; category?: string; posterUrl?: string; description?: string }) =>
      fetch(`/api/movies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListMoviesQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({ title: "Movie added" });
    },
    onError: () => toast({ title: "Failed to add movie", variant: "destructive" }),
  });
}
function useAddSeries() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (data: { accountId: number; name: string; streamUrl?: string; category?: string; posterUrl?: string; description?: string }) =>
      fetch(`/api/series`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey() });
      toast({ title: "Series added" });
    },
    onError: () => toast({ title: "Failed to add series", variant: "destructive" }),
  });
}

// ─── Add Item Dialog ──────────────────────────────────────────────────────────
type AddDialogMode = "channel" | "movie" | "series";

function AddItemDialog({
  open,
  onOpenChange,
  mode,
  accountId,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: AddDialogMode;
  accountId: number;
  onAdded: () => void;
}) {
  const [name, setName] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [posterUrl, setPosterUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [description, setDescription] = useState("");

  const addChannel = useAddChannel();
  const addMovie = useAddMovie();
  const addSeries = useAddSeries();

  const isPending = addChannel.isPending || addMovie.isPending || addSeries.isPending;

  useEffect(() => {
    if (open) {
      setName(""); setStreamUrl(""); setSelectedCats([]);
      setPosterUrl(""); setLogoUrl(""); setDescription("");
    }
  }, [open, mode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const s = streamUrl.trim();
    if (!n) return;
    const catStr = serializeCats(selectedCats);

    if (mode === "channel") {
      addChannel.mutate(
        { accountId, name: n, streamUrl: s, groupTitle: catStr || undefined, logoUrl: logoUrl.trim() || undefined },
        { onSuccess: () => { onAdded(); onOpenChange(false); } }
      );
    } else if (mode === "movie") {
      addMovie.mutate(
        { accountId, name: n, streamUrl: s, category: catStr || undefined, posterUrl: posterUrl.trim() || undefined, description: description.trim() || undefined },
        { onSuccess: () => { onAdded(); onOpenChange(false); } }
      );
    } else {
      addSeries.mutate(
        { accountId, name: n, streamUrl: s || undefined, category: catStr || undefined, posterUrl: posterUrl.trim() || undefined, description: description.trim() || undefined },
        { onSuccess: () => { onAdded(); onOpenChange(false); } }
      );
    }
  };

  const titles: Record<AddDialogMode, string> = {
    channel: "Add Channel",
    movie: "Add Movie",
    series: "Add Series",
  };
  const icons: Record<AddDialogMode, React.ReactNode> = {
    channel: <Tv className="w-4 h-4 text-blue-400" />,
    movie: <Film className="w-4 h-4 text-purple-400" />,
    series: <Clapperboard className="w-4 h-4 text-amber-400" />,
  };

  const itemType: ItemType = mode === "channel" ? "channel" : mode === "movie" ? "movie" : "series";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {icons[mode]} {titles[mode]}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-1">
          {/* Name — always required */}
          <div className="space-y-2">
            <Label>Name <span className="text-destructive">*</span></Label>
            <Input
              className="h-11 bg-secondary/50"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={mode === "channel" ? "e.g. CNN HD" : mode === "movie" ? "e.g. Inception" : "e.g. Breaking Bad"}
              autoFocus
              required
            />
          </div>

          {/* Stream / Video URL — required for channel, optional for movie & series */}
          {mode === "channel" && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5" /> Stream URL <span className="text-destructive">*</span>
              </Label>
              <Input
                className="h-11 bg-secondary/50 font-mono text-sm"
                value={streamUrl}
                onChange={e => setStreamUrl(e.target.value)}
                placeholder="https://example.com/stream.m3u8"
                required
              />
            </div>
          )}

          {(mode === "movie" || mode === "series") && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5" />
                Stream / Video URL
                <span className="text-muted-foreground text-xs">(optional)</span>
              </Label>
              <Input
                className="h-11 bg-secondary/50 font-mono text-sm"
                value={streamUrl}
                onChange={e => setStreamUrl(e.target.value)}
                placeholder="YouTube, FTP, MP4, M3U8, or any web URL…"
              />
              {/* Real-time URL type detection badge */}
              {streamUrl.trim() && (() => {
                const uType = detectUrlType(streamUrl.trim());
                if (uType === "unknown") return null;
                return (
                  <div className="flex items-center gap-1.5">
                    {uType === "youtube" && <Youtube className="w-3.5 h-3.5 text-red-400" />}
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${urlTypeBadgeClass(uType)}`}>
                      {urlTypeLabel(uType)}
                    </span>
                    {uType === "ftp" && (
                      <span className="text-[11px] text-muted-foreground">— will show copy/open option in player</span>
                    )}
                    {uType === "web" && (
                      <span className="text-[11px] text-muted-foreground">— will open in browser</span>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Group / Category — CategoryPicker (same as Edit dialog) */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5" />
              {mode === "channel" ? "Group / Category" : "Category"}
              <span className="text-muted-foreground text-xs">(optional)</span>
            </Label>
            <CategoryPicker
              itemType={itemType}
              selected={selectedCats}
              onChange={setSelectedCats}
            />
          </div>

          {/* Logo URL (channel only) */}
          {mode === "channel" && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5" /> Logo URL <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <ImageUrlOrUpload
                value={logoUrl}
                onChange={setLogoUrl}
                placeholder="https://example.com/logo.png"
              />
            </div>
          )}

          {/* Poster URL (movie & series) */}
          {(mode === "movie" || mode === "series") && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><ImageIcon className="w-3.5 h-3.5" /> Poster URL <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <ImageUrlOrUpload
                value={posterUrl}
                onChange={setPosterUrl}
                placeholder="https://example.com/poster.jpg"
              />
            </div>
          )}

          {/* Description — movie & series */}
          {(mode === "movie" || mode === "series") && (
            <div className="space-y-2">
              <Label>Description <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <textarea
                className="w-full min-h-[72px] px-3 py-2 rounded-xl border border-border/50 bg-secondary/50 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 placeholder:text-muted-foreground transition-colors"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Short description..."
              />
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || (mode === "channel" && !streamUrl.trim()) || isPending}>
              {isPending ? "Adding…" : `Add ${titles[mode].split(" ")[1]}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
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
interface EditItem { id: number; name: string; subtitle: string; streamUrl?: string | null; logoUrl?: string | null; description?: string | null; }

// Parse comma-separated category string → array of trimmed names
function parseCats(raw: string): string[] {
  return raw.split(",").map(s => s.trim()).filter(Boolean);
}
// Serialize array → comma-separated string
function serializeCats(cats: string[]): string {
  return cats.join(", ");
}

function CategoryPicker({
  itemType,
  selected,
  onChange,
}: {
  itemType: ItemType;
  selected: string[];
  onChange: (cats: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch categories for this item type (also fetch "all" to include universal ones)
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories-picker", itemType],
    queryFn: () =>
      fetch(`/api/categories`).then(r => r.json()).then((all: Category[]) =>
        all.filter(c => c.type === itemType || c.type === "all")
      ),
    staleTime: 30_000,
  });

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter(s => s !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  const addCustom = () => {
    const val = customInput.trim();
    if (!val) return;
    if (!selected.includes(val)) onChange([...selected, val]);
    setCustomInput("");
  };

  return (
    <div className="space-y-2" ref={dropdownRef}>
      {/* Selected chips */}
      <div
        className={`min-h-[44px] flex flex-wrap gap-1.5 px-3 py-2 rounded-xl border bg-secondary/50 cursor-pointer transition-colors ${
          open ? "border-primary/50 ring-2 ring-primary/20" : "border-border/50 hover:border-border"
        }`}
        onClick={() => setOpen(v => !v)}
      >
        {selected.length === 0 ? (
          <span className="text-sm text-muted-foreground self-center flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5" /> Select categories…
          </span>
        ) : (
          selected.map(cat => {
            const match = categories.find(c => c.name === cat);
            return (
              <span
                key={cat}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border"
                style={
                  match?.color
                    ? { background: match.color + "22", borderColor: match.color + "55", color: match.color }
                    : { background: "hsl(var(--secondary))", borderColor: "hsl(var(--border))", color: "hsl(var(--foreground))" }
                }
                onClick={e => { e.stopPropagation(); toggle(cat); }}
              >
                {cat}
                <X className="w-2.5 h-2.5 cursor-pointer" />
              </span>
            );
          })
        )}
        <ChevronDown className={`w-4 h-4 text-muted-foreground ml-auto self-center shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </div>

      {/* Dropdown */}
      {open && (
        <div className="rounded-xl border border-border/70 bg-popover shadow-xl overflow-hidden z-50">
          {/* Category list */}
          <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
            {categories.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                No categories yet — add them in Settings
              </p>
            ) : (
              categories.map(cat => {
                const isSelected = selected.includes(cat.name);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-left ${
                      isSelected
                        ? "bg-primary/15 text-foreground"
                        : "hover:bg-secondary/60 text-foreground"
                    }`}
                    onClick={() => toggle(cat.name)}
                  >
                    {/* Color dot */}
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: cat.color ?? "hsl(var(--muted-foreground))" }}
                    />
                    <span className="flex-1 truncate">{cat.name}</span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-primary flex items-center justify-center shrink-0">
                        <svg className="w-2.5 h-2.5 text-primary-foreground" viewBox="0 0 10 8" fill="none">
                          <path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Custom input */}
          <div className="border-t border-border/50 p-2 flex gap-2">
            <Input
              className="h-8 text-xs bg-secondary/50 flex-1"
              placeholder="Custom name…"
              value={customInput}
              onChange={e => setCustomInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
            />
            <Button type="button" size="sm" variant="outline" className="h-8 px-2" onClick={addCustom} disabled={!customInput.trim()}>
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function EditItemDialog({
  open, onOpenChange, item, categoryLabel, itemType, onSave, isPending,
}: {
  open: boolean; onOpenChange: (o: boolean) => void;
  item: EditItem | null; categoryLabel: string; itemType: ItemType;
  onSave: (id: number, name: string, category: string, streamUrl: string, logoUrl: string, description: string) => void;
  isPending: boolean;
}) {
  const [name, setName] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [streamUrl, setStreamUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open && item) {
      setName(item.name);
      setSelectedCats(parseCats(item.subtitle));
      setStreamUrl(item.streamUrl ?? "");
      setLogoUrl(item.logoUrl ?? "");
      setDescription(item.description ?? "");
    }
  }, [open, item]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (item && name.trim()) onSave(item.id, name.trim(), serializeCats(selectedCats), streamUrl.trim(), logoUrl.trim(), description.trim());
  };

  const urlType = streamUrl.trim() ? detectUrlType(streamUrl.trim()) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-primary" /> Edit Item
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 mt-1">
          <div className="space-y-2">
            <Label>Name <span className="text-destructive text-xs">*</span></Label>
            <Input
              className="h-11 bg-secondary/50"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Enter name"
              autoFocus
            />
          </div>

          {/* Stream URL */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <LinkIcon className="w-3.5 h-3.5 text-muted-foreground" />
              {itemType === "channel" ? "Stream URL" : "Stream / Video URL"}
              <span className="text-muted-foreground text-xs">(optional)</span>
            </Label>
            <Input
              className="h-11 bg-secondary/50 font-mono text-xs"
              value={streamUrl}
              onChange={e => setStreamUrl(e.target.value)}
              placeholder={itemType === "channel" ? "https://example.com/stream.m3u8" : "YouTube, FTP, MP4, M3U8, or any web URL…"}
            />
            {urlType && (
              <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${urlTypeBadgeClass(urlType)}`}>
                {urlType === "youtube" && <Youtube className="w-3 h-3" />}
                {urlTypeLabel(urlType)}
              </span>
            )}
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-muted-foreground" />
              {categoryLabel}
              <span className="text-muted-foreground text-xs">(optional)</span>
            </Label>
            <CategoryPicker
              itemType={itemType}
              selected={selectedCats}
              onChange={setSelectedCats}
            />
          </div>

          {/* Logo URL — channel only */}
          {itemType === "channel" && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-muted-foreground" /> Logo URL
                <span className="text-muted-foreground text-xs">(optional)</span>
              </Label>
              <ImageUrlOrUpload
                value={logoUrl}
                onChange={setLogoUrl}
                placeholder="https://example.com/logo.png"
              />
            </div>
          )}

          {/* Poster URL — movie & series */}
          {(itemType === "movie" || itemType === "series") && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-muted-foreground" /> Poster URL
                <span className="text-muted-foreground text-xs">(optional)</span>
              </Label>
              <ImageUrlOrUpload
                value={logoUrl}
                onChange={setLogoUrl}
                placeholder="https://example.com/poster.jpg"
              />
            </div>
          )}

          {/* Description — movie & series */}
          {(itemType === "movie" || itemType === "series") && (
            <div className="space-y-2">
              <Label>Description <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Textarea
                className="bg-secondary/50 min-h-[80px] resize-none"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Short description…"
              />
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim() || isPending} className="bg-primary hover:bg-primary/90">
              {isPending ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Item Row ─────────────────────────────────────────────────────────────────
function CategoryBadges({ subtitle }: { subtitle?: string }) {
  if (!subtitle) return null;
  const cats = parseCats(subtitle);
  if (cats.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-0.5">
      {cats.map(cat => (
        <span
          key={cat}
          className="inline-block px-1.5 py-px rounded-full text-[10px] font-semibold bg-secondary/70 text-muted-foreground border border-border/40 leading-tight"
        >
          {cat}
        </span>
      ))}
    </div>
  );
}

function ItemRow({
  id, name, subtitle, imageUrl, streamUrl, description, itemType, onEdit, onDelete, onPlay,
}: {
  id: number; name: string; subtitle?: string; imageUrl?: string | null; streamUrl?: string | null;
  description?: string | null; itemType: "channel" | "movie" | "series";
  onEdit: (item: EditItem) => void;
  onDelete: (id: number) => void;
  onPlay?: () => void;
}) {
  const [status, setStatus] = useState<"ok" | "error" | "untested">(() => getStreamStatus(itemType, id));

  // Refresh status on window focus (after playing) AND when background checks update
  useEffect(() => {
    const refresh = () => setStatus(getStreamStatus(itemType, id));
    window.addEventListener("focus", refresh);
    window.addEventListener(STREAM_CHECKS_UPDATED, refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener(STREAM_CHECKS_UPDATED, refresh);
    };
  }, [itemType, id]);

  const hasUrl    = !!streamUrl;
  const canPlay   = hasUrl && onPlay;

  // Dot appearance
  const dot = !hasUrl
    ? { color: "bg-muted-foreground/30", title: "Stream URL নেই — play হবে না" }
    : status === "ok"
    ? { color: "bg-green-400 shadow-[0_0_5px_rgba(74,222,128,0.9)]",  title: "✓ Play হয়েছে" }
    : status === "error"
    ? { color: "bg-red-500 shadow-[0_0_5px_rgba(239,68,68,0.9)]",     title: "✗ Play হয়নি (error)" }
    : { color: "bg-zinc-500/60",                                        title: "এখনো play করা হয়নি" };

  const urlType   = streamUrl ? detectUrlType(streamUrl) : "unknown";
  const typeLabel = urlType !== "unknown" ? urlTypeLabel(urlType) : null;
  const typeBadge = urlType !== "unknown" ? urlTypeBadgeClass(urlType) : "";

  return (
    <div className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 group
      ${!hasUrl ? "opacity-60 hover:opacity-80" : "hover:bg-secondary/50"}`}>

      {/* Thumbnail */}
      <div
        className={`relative w-10 h-10 rounded-lg bg-secondary/70 shrink-0 overflow-hidden flex items-center justify-center ${canPlay ? "cursor-pointer" : ""}`}
        onClick={canPlay ? onPlay : undefined}
      >
        {imageUrl ? (
          <img src={imageUrl} alt="" className="w-full h-full object-cover"
            onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
        ) : (
          <div className="w-4 h-4 rounded-full bg-primary/20" />
        )}
        {canPlay && (
          <div className="absolute inset-0 bg-black/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Play className="w-4 h-4 text-white fill-white" />
          </div>
        )}
        {/* Status dot */}
        <span className={`absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full border border-background/80 ${dot.color}`} title={dot.title} />
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="text-sm font-medium truncate leading-tight text-foreground">{name}</p>
          {typeLabel && (
            <span className={`hidden sm:inline-flex shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${typeBadge}`}>
              {typeLabel}
            </span>
          )}
        </div>
        <CategoryBadges subtitle={subtitle} />
      </div>

      {/* Quick play button on hover */}
      {canPlay && (
        <button
          onClick={onPlay}
          className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-primary bg-primary/10 border border-primary/20 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-primary/20 active:scale-90"
          title="Play"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
        </button>
      )}

      {/* 3-dot menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0">
            <MoreVertical className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          {onPlay && (
            <>
              <DropdownMenuItem onClick={onPlay} disabled={!hasUrl}>
                <Play className="w-3.5 h-3.5 mr-2 text-primary" /> Play
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => onEdit({ id, name, subtitle: subtitle ?? "", streamUrl, logoUrl: imageUrl, description })}>
            <Pencil className="w-3.5 h-3.5 mr-2 text-blue-400" /> Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onDelete(id)} className="text-destructive focus:bg-destructive/10 focus:text-destructive">
            <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
  const [addOpen, setAddOpen] = useState(false);
  const [, navigate] = useLocation();
  const deleteChannel = useDeleteChannel();
  const editChannel = useEditChannel();

  const { data, isLoading } = useListChannels({
    accountId, search: search || undefined, limit, offset: 0,
  } as any, { query: { queryKey: [...getListChannelsQueryKey(), accountId, search, limit] } });

  const items = (data as any)?.items ?? [];
  const total = (data as any)?.total ?? 0;

  // Background stream check for untested items whenever the list loads
  useEffect(() => {
    if (items.length > 0) {
      runStreamChecks("channel", items, { force: false }).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <SearchBar value={search} onChange={v => { setSearch(v); setLimit(PAGE_SIZE); }} />
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 h-10 gap-1.5 border-primary/30 text-primary hover:bg-primary/10 hover:border-primary/60"
          onClick={() => setAddOpen(true)}
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </Button>
      </div>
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
              streamUrl={ch.streamUrl}
              itemType="channel"
              onEdit={setEditItem}
              onDelete={setDeleteId}
              onPlay={() => ch.streamUrl && navigate(`/player?url=${encodeURIComponent(ch.streamUrl)}&title=${encodeURIComponent(ch.name)}&type=channel&id=${ch.id}&from=/playlists`)}
            />
          ))}
          {items.length < total && (
            <LoadMore shown={items.length} total={total} onLoad={() => setLimit(l => l + PAGE_SIZE)} />
          )}
        </div>
      )}
      <AddItemDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        mode="channel"
        accountId={accountId}
        onAdded={() => setLimit(PAGE_SIZE)}
      />
      <EditItemDialog
        open={!!editItem}
        onOpenChange={o => { if (!o) setEditItem(null); }}
        item={editItem}
        categoryLabel="Group / Category"
        itemType="channel"
        onSave={(id, name, category, streamUrl, logoUrl) => {
          editChannel.mutate({ id, name, groupTitle: category, streamUrl: streamUrl || undefined, logoUrl: logoUrl || undefined }, { onSuccess: () => setEditItem(null) });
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
  const [addOpen, setAddOpen] = useState(false);
  const [, navigate] = useLocation();
  const deleteMovie = useDeleteMovie();
  const editMovie = useEditMovie();

  const { data, isLoading } = useListMovies({
    accountId, search: search || undefined, limit, offset: 0,
  } as any, { query: { queryKey: [...getListMoviesQueryKey(), accountId, search, limit] } });

  const items = (data as any)?.items ?? [];
  const total = (data as any)?.total ?? 0;

  // Background stream check for untested items whenever the list loads
  useEffect(() => {
    if (items.length > 0) {
      runStreamChecks("movie", items, { force: false }).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <SearchBar value={search} onChange={v => { setSearch(v); setLimit(PAGE_SIZE); }} />
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 h-10 gap-1.5 border-purple-500/30 text-purple-400 hover:bg-purple-500/10 hover:border-purple-500/60"
          onClick={() => setAddOpen(true)}
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </Button>
      </div>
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
              streamUrl={m.streamUrl}
              description={m.description ?? null}
              itemType="movie"
              onEdit={setEditItem}
              onDelete={setDeleteId}
              onPlay={() => m.streamUrl && navigate(`/player?url=${encodeURIComponent(m.streamUrl)}&title=${encodeURIComponent(m.name)}&type=movie&id=${m.id}&from=/playlists`)}
            />
          ))}
          {items.length < total && (
            <LoadMore shown={items.length} total={total} onLoad={() => setLimit(l => l + PAGE_SIZE)} />
          )}
        </div>
      )}
      <AddItemDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        mode="movie"
        accountId={accountId}
        onAdded={() => setLimit(PAGE_SIZE)}
      />
      <EditItemDialog
        open={!!editItem}
        onOpenChange={o => { if (!o) setEditItem(null); }}
        item={editItem}
        categoryLabel="Category"
        itemType="movie"
        onSave={(id, name, category, streamUrl, posterUrl, description) => {
          editMovie.mutate({ id, name, category, streamUrl: streamUrl || undefined, posterUrl: posterUrl || undefined, description: description || undefined }, { onSuccess: () => setEditItem(null) });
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
  const [addOpen, setAddOpen] = useState(false);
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
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <SearchBar value={search} onChange={v => { setSearch(v); setLimit(PAGE_SIZE); }} />
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 h-10 gap-1.5 border-amber-500/30 text-amber-400 hover:bg-amber-500/10 hover:border-amber-500/60"
          onClick={() => setAddOpen(true)}
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </Button>
      </div>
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
              streamUrl={s.streamUrl}
              description={s.description ?? null}
              itemType="series"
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
      <AddItemDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        mode="series"
        accountId={accountId}
        onAdded={() => setLimit(PAGE_SIZE)}
      />
      <EditItemDialog
        open={!!editItem}
        onOpenChange={o => { if (!o) setEditItem(null); }}
        item={editItem}
        categoryLabel="Category"
        itemType="series"
        onSave={(id, name, category, streamUrl, posterUrl, description) => {
          editSeries.mutate({ id, name, category, streamUrl: streamUrl || undefined, posterUrl: posterUrl || undefined, description: description || undefined }, { onSuccess: () => setEditItem(null) });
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
