import { Link, useLocation } from "wouter";
import { 
  Home, 
  Tv, 
  Film, 
  Clapperboard, 
  Search, 
  Heart, 
  Settings, 
  ListVideo,
  Clock
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MobileHeaderActionProvider, useMobileHeaderAction } from "./mobile-header-action";
import MiniPlayer from "@/components/mini-player";

interface SidebarShellProps {
  children: React.ReactNode;
}

const navItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/live", label: "Live TV", icon: Tv },
  { href: "/movies", label: "Movies", icon: Film },
  { href: "/series", label: "Series", icon: Clapperboard },
  { href: "/favorites", label: "Favorites", icon: Heart },
  { href: "/history", label: "History", icon: Clock },
  { href: "/playlists", label: "Playlists", icon: ListVideo },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Items shown in the bottom nav on mobile (7 items — Search is critical on mobile)
const bottomNavItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/live", label: "Live TV", icon: Tv },
  { href: "/search", label: "Search", icon: Search },
  { href: "/movies", label: "Movies", icon: Film },
  { href: "/series", label: "Series", icon: Clapperboard },
  { href: "/playlists", label: "Playlists", icon: ListVideo },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Page title + subtitle shown in the mobile header (home excluded → shows "Vision")
const mobilePageInfo: Record<string, { title: string; subtitle: string }> = {
  "/live":       { title: "Live TV",      subtitle: "Watch channels in real-time" },
  "/movies":     { title: "Movies",       subtitle: "Explore your VOD library" },
  "/series":     { title: "TV Series",    subtitle: "Binge your favorite shows" },
  "/favorites":  { title: "My Favorites", subtitle: "Your hand-picked collection." },
  "/search":     { title: "Search",       subtitle: "What do you want to watch?" },
  "/history":    { title: "Watch History", subtitle: "Pick up where you left off" },
  "/playlists":  { title: "My Playlists", subtitle: "Manage your playlists" },
  "/settings":   { title: "Settings",     subtitle: "Manage your preferences" },
};

export function SidebarShell({ children }: SidebarShellProps) {
  return (
    <MobileHeaderActionProvider>
      <SidebarShellInner>{children}</SidebarShellInner>
    </MobileHeaderActionProvider>
  );
}

function SidebarShellInner({ children }: SidebarShellProps) {
  const [location] = useLocation();
  const { action } = useMobileHeaderAction();

  // Full-screen on player page — no chrome at all
  if (location.startsWith('/player')) {
    return <>{children}</>;
  }

  // Find current page info for mobile header (undefined on home "/")
  const currentPage = Object.entries(mobilePageInfo).find(
    ([href]) => location === href || location.startsWith(href + "/")
  )?.[1];

  return (
    <div className="flex min-h-screen bg-background text-foreground">

      {/* ── Desktop sidebar ─────────────────────────────────────────────── */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-64 border-r border-border/50 bg-card/50 backdrop-blur-xl z-50 flex-col pt-8 pb-6 px-4">
        <div className="flex items-center gap-3 px-3 mb-10">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground font-bold text-xl">
            V
          </div>
          <span className="font-bold text-xl tracking-tight">Vision</span>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const isActive =
              location === item.href ||
              (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <div
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-md cursor-pointer transition-all duration-300",
                    isActive
                      ? "bg-primary text-primary-foreground font-medium shadow-[0_0_15px_rgba(225,29,72,0.3)]"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  )}
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-8">
          <div className="px-3 py-3 rounded-lg bg-secondary/30 border border-border/50 backdrop-blur-sm">
            <p className="text-xs text-muted-foreground font-medium mb-1">Status</p>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]" />
              <span className="text-sm font-medium">All systems go</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main content ────────────────────────────────────────────────── */}
      <main className="flex-1 md:ml-64 min-h-screen relative overflow-x-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-background pointer-events-none -z-10" />
        <div className="p-4 pt-[80px] md:pt-8 md:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full">
          {children}
        </div>
      </main>

      {/* ── Mobile top bar ──────────────────────────────────────────────── */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-50 flex items-center gap-3 px-4 h-16 bg-card/80 backdrop-blur-xl border-b border-border/50">
        <div className="w-7 h-7 rounded bg-primary flex items-center justify-center text-primary-foreground font-bold text-base shrink-0">
          V
        </div>
        {currentPage ? (
          <div className="flex flex-col justify-center min-w-0 flex-1">
            <span className="font-bold text-base tracking-tight leading-tight truncate">{currentPage.title}</span>
            <span className="text-[11px] text-muted-foreground leading-tight truncate">{currentPage.subtitle}</span>
          </div>
        ) : (
          <span className="font-bold text-lg tracking-tight flex-1">Vision</span>
        )}
        {/* Right-corner action slot — pages inject content here */}
        {action && <div className="shrink-0">{action}</div>}
      </header>

      {/* ── Mobile bottom navigation ─────────────────────────────────────── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/90 backdrop-blur-xl border-t border-border/50 flex items-center justify-around px-2 h-16 safe-area-inset-bottom">
        {bottomNavItems.map((item) => {
          const isActive =
            location === item.href ||
            (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href}>
              <div
                className={cn(
                  "flex flex-col items-center gap-0.5 px-1.5 py-1 rounded-lg transition-all duration-200 min-w-[44px]",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <item.icon
                  className={cn(
                    "w-5 h-5 transition-transform duration-200",
                    isActive && "scale-110 drop-shadow-[0_0_6px_rgba(225,29,72,0.7)]"
                  )}
                />
                <span className={cn("text-[9px] font-medium leading-none", isActive ? "text-primary" : "text-muted-foreground")}>
                  {item.label}
                </span>
              </div>
            </Link>
          );
        })}
      </nav>
      <MiniPlayer />
    </div>
  );
}
