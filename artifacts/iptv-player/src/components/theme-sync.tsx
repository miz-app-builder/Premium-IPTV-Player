import { useEffect } from "react";
import { useTheme } from "next-themes";
import { useGetSettings } from "@workspace/api-client-react";

/**
 * Reads the saved theme from the API on app load and applies it
 * via next-themes so the DOM class matches the user's preference.
 */
export default function ThemeSync() {
  const { data: settings } = useGetSettings();
  const { setTheme } = useTheme();

  useEffect(() => {
    if (settings?.theme) {
      setTheme(settings.theme);
    }
  }, [settings?.theme, setTheme]);

  return null;
}
