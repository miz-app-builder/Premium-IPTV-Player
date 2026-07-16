import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, PlayCircle, HardDrive, Languages, Subtitles, Settings2, SkipForward } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { useSkipDuration, SKIP_OPTIONS } from "@/hooks/use-skip-duration";

export default function SettingsPage() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettingsMutation = useUpdateSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { setTheme } = useTheme();
  const { skipSeconds, updateSkipSeconds } = useSkipDuration();

  const handleUpdate = (updates: any) => {
    // Apply theme immediately if it's being changed
    if (updates.theme) {
      setTheme(updates.theme);
    }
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

  if (isLoading) {
    return (
      <div className="space-y-8 animate-in fade-in max-w-3xl">
        <div>
          <div className="h-10 w-48 bg-secondary/50 rounded-lg animate-pulse mb-2" />
          <div className="h-5 w-64 bg-secondary/50 rounded animate-pulse" />
        </div>
        {[1,2,3].map(i => (
          <div key={i} className="h-32 bg-secondary/20 rounded-xl border border-border/50 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6 animate-in fade-in duration-500 pb-12">
      <div className="hidden md:block">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Settings</h1>
        <p className="text-muted-foreground mt-1 text-sm">Manage your app preferences and playback experience.</p>
      </div>

      {/* Appearance */}
      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-4 md:px-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <Monitor className="w-5 h-5 text-primary shrink-0" />
          <h2 className="text-base font-bold md:text-lg">Appearance</h2>
        </div>
        <div className="px-4 py-4 md:px-6 md:py-6 space-y-4">
          {/* Theme — stacks on mobile */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Theme</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Select your preferred color interface.</p>
            </div>
            <Select
              value={settings?.theme || "dark"}
              onValueChange={(val: any) => handleUpdate({ theme: val })}
            >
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
        </div>
      </div>

      {/* Playback */}
      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-4 md:px-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <PlayCircle className="w-5 h-5 text-purple-500 shrink-0" />
          <h2 className="text-base font-bold md:text-lg">Playback</h2>
        </div>
        <div className="px-4 py-4 md:px-6 md:py-6 space-y-4">

          {/* Auto-play — switch stays inline */}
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

          {/* Hardware Acceleration — switch stays inline */}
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

          {/* Skip Duration */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base flex items-center gap-2">
                <SkipForward className="w-4 h-4 text-primary" /> Skip Duration
              </Label>
              <p className="text-xs text-muted-foreground md:text-sm">
                How many seconds to skip on double-tap or swipe in the player.
              </p>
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
                    border: skipSeconds === sec
                      ? "1px solid hsl(var(--primary))"
                      : "1px solid hsl(var(--border))",
                    background: skipSeconds === sec
                      ? "hsl(var(--primary))"
                      : "hsl(var(--secondary) / 0.5)",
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

          {/* Default Quality — stacks on mobile */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Default Quality</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Preferred resolution for VOD content.</p>
            </div>
            <Select
              value={settings?.defaultQuality || "auto"}
              onValueChange={(val: any) => handleUpdate({ defaultQuality: val })}
            >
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
        </div>
      </div>

      {/* Advanced */}
      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-4 md:px-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <Settings2 className="w-5 h-5 text-amber-500 shrink-0" />
          <h2 className="text-base font-bold md:text-lg">Advanced</h2>
        </div>
        <div className="px-4 py-4 md:px-6 md:py-6 space-y-4">
          {/* Buffer Size — stacks on mobile */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label className="text-sm font-semibold md:text-base">Streaming Buffer Size</Label>
              <p className="text-xs text-muted-foreground md:text-sm">Larger buffers prevent stuttering but delay startup.</p>
            </div>
            <Select
              value={settings?.bufferSize || "medium"}
              onValueChange={(val: any) => handleUpdate({ bufferSize: val })}
            >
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
      </div>

      <div className="flex justify-end pt-2">
        <Button variant="outline" className="w-full sm:w-auto text-muted-foreground" onClick={() => {
          handleUpdate({
            theme: 'dark',
            autoPlay: true,
            hardwareAcceleration: true,
            defaultQuality: 'auto',
            bufferSize: 'medium',
          });
        }}>
          Reset to Defaults
        </Button>
      </div>
    </div>
  );
}
