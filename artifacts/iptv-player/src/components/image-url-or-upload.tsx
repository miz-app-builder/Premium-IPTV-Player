import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Image as ImageIcon, Upload, X, Loader2 } from "lucide-react";

interface ImageUrlOrUploadProps {
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
}

/**
 * Dual-mode image input: type a URL OR pick a file from device.
 *
 * Upload path (local-first):
 *   1. FileReader reads the file as a base64 data URL — no server involved.
 *   2. The data URL is stored directly in the logoUrl / posterUrl field in DB.
 *
 * URL path:
 *   Just type/paste any https:// URL.
 *
 * The two modes are mutually exclusive — picking a file clears any typed URL
 * and vice-versa.
 */
export function ImageUrlOrUpload({
  value,
  onChange,
  placeholder = "https://example.com/image.jpg",
}: ImageUrlOrUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 5 MB guard — base64 overhead is ~33%, so ~3.75 MB actual image
    if (file.size > 5 * 1024 * 1024) {
      setError("Image too large (max 5 MB) — use a URL instead");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }

    setError(null);
    setReading(true);

    const reader = new FileReader();
    reader.onload = () => {
      onChange(reader.result as string); // data:image/... base64 string
      setReading(false);
    };
    reader.onerror = () => {
      setError("Could not read file — try a URL instead");
      setReading(false);
    };
    reader.readAsDataURL(file);

    // reset so same file can be re-selected
    if (fileRef.current) fileRef.current.value = "";
  };

  const clear = () => {
    onChange("");
    setError(null);
  };

  const isDataUrl = value.startsWith("data:");

  return (
    <div className="space-y-2">
      {/* Preview */}
      {value && (
        <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-border/50 bg-secondary/60 shrink-0">
          <img
            src={value}
            alt="preview"
            className="w-full h-full object-cover"
            onError={e => { (e.target as HTMLImageElement).style.opacity = "0.2"; }}
          />
          <button
            type="button"
            onClick={clear}
            className="absolute top-0.5 right-0.5 bg-background/80 rounded-full p-0.5 hover:bg-destructive/20 transition-colors"
            title="Remove"
          >
            <X className="w-3 h-3 text-foreground" />
          </button>
        </div>
      )}

      {/* URL input — hidden when a local file is loaded (data URL) */}
      {!isDataUrl && (
        <div className="flex gap-2">
          <div className="relative flex-1">
            <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <Input
              className="h-11 bg-secondary/50 pl-8 font-mono text-xs"
              value={value}
              onChange={e => { setError(null); onChange(e.target.value); }}
              placeholder={placeholder}
            />
          </div>

          {/* Upload button */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0 border-dashed border-border/70 hover:border-primary/50 hover:bg-primary/5"
            onClick={() => fileRef.current?.click()}
            disabled={reading}
            title="Upload image from device (saved locally)"
          >
            {reading ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
            ) : (
              <Upload className="w-4 h-4 text-muted-foreground" />
            )}
          </Button>
        </div>
      )}

      {/* When a local file is loaded — show a "switch to URL" option */}
      {isDataUrl && (
        <button
          type="button"
          onClick={clear}
          className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
        >
          Use a URL instead
        </button>
      )}

      {/* Hidden file input */}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Error */}
      {error && (
        <p className="text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
