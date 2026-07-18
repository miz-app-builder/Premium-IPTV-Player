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
 * A dual-mode image input: type a URL OR upload a file.
 * - Typing a URL clears any previously uploaded file reference.
 * - Uploading a file replaces the URL with the server-returned URL.
 * - A small preview is shown when a valid value is present.
 */
export function ImageUrlOrUpload({
  value,
  onChange,
  placeholder = "https://example.com/image.jpg",
}: ImageUrlOrUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/images", { method: "POST", body: fd });
      if (!res.ok) throw new Error("Upload failed");
      const { url } = await res.json();
      onChange(url);
    } catch {
      setError("Upload failed — try a URL instead");
    } finally {
      setUploading(false);
      // reset so same file can be re-selected
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const clear = () => {
    onChange("");
    setError(null);
  };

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

      {/* URL input */}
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
          disabled={uploading}
          title="Upload image from device"
        >
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
          ) : (
            <Upload className="w-4 h-4 text-muted-foreground" />
          )}
        </Button>
      </div>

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
