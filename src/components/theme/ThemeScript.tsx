export const THEME_STORAGE_KEY = "garden:appearance:v1";

/**
 * Runs synchronously in <head> before hydration so explicit Light/Dark choices
 * never flash the wrong theme on first paint.
 */
export function ThemeScript() {
  const script = `
(function() {
  try {
    var raw = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    var mode = raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = mode === "dark" || (mode === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.dataset.themeMode = mode;
  } catch (e) {}
})();
`;
  return (
    <script
      dangerouslySetInnerHTML={{ __html: script }}
      suppressHydrationWarning
    />
  );
}
