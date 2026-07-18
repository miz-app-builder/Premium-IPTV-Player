// ─── URL Type Detection ───────────────────────────────────────────────────────
// Detects what kind of URL has been provided so the player can choose
// the correct renderer: YouTube iframe, HLS.js, native video, FTP, or web.

export type UrlType =
  | "youtube"       // youtube.com/watch or youtu.be — render as iframe embed
  | "hls"           // .m3u8 / /hls/ — HLS.js player
  | "direct-video"  // .mp4 .mkv .avi .webm .ts .mov — native <video>
  | "ftp"           // ftp:// — cannot play; offer copy/open
  | "web"           // any other http/https URL
  | "unknown";      // empty or unparseable

/**
 * Extract a YouTube video ID from any YouTube URL variant:
 *   https://www.youtube.com/watch?v=VIDEO_ID
 *   https://youtu.be/VIDEO_ID
 *   https://www.youtube.com/embed/VIDEO_ID
 *   https://m.youtube.com/watch?v=VIDEO_ID
 * Returns null if not a YouTube URL.
 */
export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
    if (host === "youtu.be") return u.pathname.slice(1).split("?")[0] || null;
    if (host === "youtube.com") {
      if (u.pathname.startsWith("/embed/")) return u.pathname.split("/")[2] || null;
      return u.searchParams.get("v");
    }
  } catch { /* ignore */ }
  return null;
}

const DIRECT_VIDEO_EXTS = [".mp4", ".mkv", ".avi", ".webm", ".ts", ".mov", ".flv", ".wmv", ".m4v", ".ogv"];

export function detectUrlType(url: string): UrlType {
  if (!url || !url.trim()) return "unknown";
  const lower = url.toLowerCase().split("?")[0]; // strip query string for ext checks

  if (extractYouTubeId(url) !== null) return "youtube";
  if (lower.startsWith("ftp://")) return "ftp";
  if (lower.includes(".m3u8") || lower.includes("/hls/")) return "hls";
  if (DIRECT_VIDEO_EXTS.some((ext) => lower.endsWith(ext))) return "direct-video";
  if (lower.startsWith("http://") || lower.startsWith("https://")) return "web";
  return "unknown";
}

/** Human-readable label for display in the UI */
export function urlTypeLabel(t: UrlType): string {
  switch (t) {
    case "youtube":      return "YouTube";
    case "hls":          return "HLS Stream";
    case "direct-video": return "Direct Video";
    case "ftp":          return "FTP";
    case "web":          return "Web URL";
    default:             return "";
  }
}

/** Badge color class for the label */
export function urlTypeBadgeClass(t: UrlType): string {
  switch (t) {
    case "youtube":      return "bg-red-500/15 text-red-400 border-red-500/30";
    case "hls":          return "bg-blue-500/15 text-blue-400 border-blue-500/30";
    case "direct-video": return "bg-green-500/15 text-green-400 border-green-500/30";
    case "ftp":          return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    case "web":          return "bg-purple-500/15 text-purple-400 border-purple-500/30";
    default:             return "";
  }
}
