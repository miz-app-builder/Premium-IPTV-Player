import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Monitor, Moon, Sun, PlayCircle, HardDrive, Languages, Subtitles, Settings2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";

export default function SettingsPage() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettingsMutation = useUpdateSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleUpdate = (updates: any) => {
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
    <div className="max-w-3xl space-y-8 animate-in fade-in duration-500 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">Manage your app preferences and playback experience.</p>
      </div>

      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <Monitor className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-bold">Appearance</h2>
        </div>
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base font-semibold">Theme</Label>
              <p className="text-sm text-muted-foreground">Select your preferred color interface.</p>
            </div>
            <Select 
              value={settings?.theme || "dark"} 
              onValueChange={(val: any) => handleUpdate({ theme: val })}
            >
              <SelectTrigger className="w-[180px] bg-secondary/50">
                <SelectValue placeholder="Select theme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark"><div className="flex items-center gap-2"><Moon className="w-4 h-4"/> Dark (Recommended)</div></SelectItem>
                <SelectItem value="light"><div className="flex items-center gap-2"><Sun className="w-4 h-4"/> Light</div></SelectItem>
                <SelectItem value="system"><div className="flex items-center gap-2"><Monitor className="w-4 h-4"/> System</div></SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <PlayCircle className="w-5 h-5 text-purple-500" />
          <h2 className="text-lg font-bold">Playback</h2>
        </div>
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base font-semibold">Auto-play Next Episode</Label>
              <p className="text-sm text-muted-foreground">Automatically start the next episode of a series.</p>
            </div>
            <Switch 
              checked={settings?.autoPlay ?? true}
              onCheckedChange={(checked) => handleUpdate({ autoPlay: checked })}
              className="data-[state=checked]:bg-primary"
            />
          </div>
          
          <Separator className="bg-border/50" />
          
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base font-semibold">Hardware Acceleration</Label>
              <p className="text-sm text-muted-foreground">Use GPU for smoother video decoding (requires restart).</p>
            </div>
            <Switch 
              checked={settings?.hardwareAcceleration ?? true}
              onCheckedChange={(checked) => handleUpdate({ hardwareAcceleration: checked })}
              className="data-[state=checked]:bg-primary"
            />
          </div>

          <Separator className="bg-border/50" />

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base font-semibold">Default Quality</Label>
              <p className="text-sm text-muted-foreground">Preferred resolution for VOD content.</p>
            </div>
            <Select 
              value={settings?.defaultQuality || "auto"} 
              onValueChange={(val: any) => handleUpdate({ defaultQuality: val })}
            >
              <SelectTrigger className="w-[180px] bg-secondary/50">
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

      <div className="bg-card border border-border/50 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border/50 flex items-center gap-3 bg-secondary/20">
          <Settings2 className="w-5 h-5 text-amber-500" />
          <h2 className="text-lg font-bold">Advanced</h2>
        </div>
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base font-semibold">Streaming Buffer Size</Label>
              <p className="text-sm text-muted-foreground">Larger buffers prevent stuttering but delay startup.</p>
            </div>
            <Select 
              value={settings?.bufferSize || "medium"} 
              onValueChange={(val: any) => handleUpdate({ bufferSize: val })}
            >
              <SelectTrigger className="w-[180px] bg-secondary/50">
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
      
      <div className="flex justify-end pt-4">
        <Button variant="outline" className="text-muted-foreground" onClick={() => {
          // Reset to defaults
          handleUpdate({
            theme: 'dark',
            autoPlay: true,
            hardwareAcceleration: true,
            defaultQuality: 'auto',
            bufferSize: 'medium'
          });
        }}>
          Reset to Defaults
        </Button>
      </div>
    </div>
  );
}
