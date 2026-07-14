import { Link, useLocation } from "wouter";
import { 
  Home, 
  Tv, 
  Film, 
  Clapperboard, 
  Search, 
  Heart, 
  Settings, 
  ListVideo 
} from "lucide-react";
import { cn } from "@/lib/utils";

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
  { href: "/accounts", label: "Playlists", icon: ListVideo },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function SidebarShell({ children }: SidebarShellProps) {
  const [location] = useLocation();

  // Hide sidebar on player page
  if (location.startsWith('/player')) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 w-64 border-r border-border/50 bg-card/50 backdrop-blur-xl z-50 flex flex-col pt-8 pb-6 px-4">
        <div className="flex items-center gap-3 px-3 mb-10">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground font-bold text-xl">
            V
          </div>
          <span className="font-bold text-xl tracking-tight">Vision</span>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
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
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]"></span>
              <span className="text-sm font-medium">All systems go</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-64 min-h-screen relative">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-background pointer-events-none -z-10" />
        <div className="p-8 max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
