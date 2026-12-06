export type Theme = "system" | "light" | "dark";

/** Applies a theme with a brief colour cross-fade instead of a hard flash. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  localStorage.setItem("daymark-theme", theme);
  root.classList.add("theme-switching");
  root.classList.remove("system", "light", "dark");
  root.classList.add(theme);
  window.setTimeout(() => root.classList.remove("theme-switching"), 300);
}

export function currentTheme(): Theme {
  const root = document.documentElement;
  return root.classList.contains("dark") ? "dark" : root.classList.contains("light") ? "light" : "system";
}
