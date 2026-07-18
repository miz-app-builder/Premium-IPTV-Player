import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';

import { SidebarShell } from '@/components/layout/sidebar-shell';
import { MiniPlayerProvider } from '@/contexts/mini-player-context';
import Home from '@/pages/home';
import PlaylistsPage from '@/pages/playlists';
import PlaylistDetailPage from '@/pages/playlist-detail';
import LivePage from '@/pages/live';
import MoviesPage from '@/pages/movies';
import SeriesPage from '@/pages/series';
import SearchPage from '@/pages/search';
import FavoritesPage from '@/pages/favorites';
import PlayerPage from '@/pages/player';
import SettingsPage from '@/pages/settings';
import HistoryPage from '@/pages/history';
import ThemeSync from '@/components/theme-sync';
import { AppLockGate } from '@/components/app-lock-screen';
import { useGetSettings } from '@workspace/api-client-react';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <SidebarShell>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/playlists" component={PlaylistsPage} />
        <Route path="/playlists/:id" component={PlaylistDetailPage} />
        <Route path="/live" component={LivePage} />
        <Route path="/movies" component={MoviesPage} />
        <Route path="/series" component={SeriesPage} />
        <Route path="/search" component={SearchPage} />
        <Route path="/favorites" component={FavoritesPage} />
        <Route path="/player" component={PlayerPage} />
        <Route path="/history" component={HistoryPage} />
        <Route path="/settings" component={SettingsPage} />
        <Route component={NotFound} />
      </Switch>
    </SidebarShell>
  );
}

function AppWithLock() {
  const { data: settings, isLoading: isSettingsLoading } = useGetSettings();
  return (
    <AppLockGate
      appLockEnabled={!!settings?.appLockEnabled}
      hasLockPin={!!settings?.hasLockPin}
      isSettingsLoading={isSettingsLoading}
    >
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <ThemeSync />
        <Router />
      </WouterRouter>
    </AppLockGate>
  );
}

function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <MiniPlayerProvider>
          <TooltipProvider>
            <AppWithLock />
            <Toaster />
          </TooltipProvider>
        </MiniPlayerProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
