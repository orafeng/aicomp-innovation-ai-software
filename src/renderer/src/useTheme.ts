import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  PALETTES,
  THEME_STORAGE_KEY,
  isThemeId,
  resolveTheme,
  type ResolvedTheme,
  type ThemeId,
} from "../../core/themes";
import { normalizeThemeColor, readThemeAccent, themeAccentTokens, THEME_ACCENT_STORAGE_KEY } from "../../core/themeAccent";

/**
 * Theme state.
 *
 * The palette is applied by setting `data-theme` on <html>, and the attribute is
 * also written by an inline script in index.html before first paint. Without
 * that script the app flashes the default palette for one frame on every launch,
 * which is the single most visible kind of polish failure in a dark theme.
 */

function readStored(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(raw) ? raw : "light";
  } catch {
    return "light";
  }
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

const THEME_FADE_MS = 280;

export function useTheme() {
  const [preference, setPreference] = useState<ThemeId>(readStored);
  const [prefersDark, setPrefersDark] = useState(systemPrefersDark);
  const [accentColor, setAccentColorState] = useState<string | null>(readThemeAccent);
  const previousTheme = useRef<ResolvedTheme | null>(null);
  const themeFadeTimer = useRef<number | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => setPrefersDark(e.matches);
    query.addEventListener("change", handler);
    return () => query.removeEventListener("change", handler);
  }, []);

  const resolved: ResolvedTheme = resolveTheme(preference, prefersDark);

  useLayoutEffect(() => {
    const previous = previousTheme.current;
    previousTheme.current = resolved;
    if (
      previous !== null &&
      previous !== resolved &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const root = document.documentElement;
      if (themeFadeTimer.current !== null) window.clearTimeout(themeFadeTimer.current);
      root.dataset.themeSwitching = "";
      document.body.offsetHeight;
      themeFadeTimer.current = window.setTimeout(() => {
        delete root.dataset.themeSwitching;
        themeFadeTimer.current = null;
      }, THEME_FADE_MS);
    }

    document.documentElement.dataset.theme = resolved;
    // color-scheme must follow the palette, not the OS preference. It drives
    // native widgets - scrollbars, <select> popups, form controls, the caret.
    // Leaving it at the system value meant a light palette (rose, sand) got a
    // dark scrollbar and a dark select popup: the page and its own chrome
    // disagreed about which scheme they were in.
    document.documentElement.style.colorScheme = PALETTES[resolved].scheme;
    const root = document.documentElement;
    const palette = PALETTES[resolved];
    const accentTokens = accentColor ? themeAccentTokens(accentColor, palette) : null;
    for (const [name, value] of Object.entries(accentTokens ?? {})) {
      root.style.setProperty(name, value);
    }
    if (!accentTokens) {
      for (const name of ["--ds-accent", "--ds-accent-hover", "--ds-accent-soft", "--ds-bg-active", "--ds-bg-chip", "--ds-border-strong"]) {
        root.style.removeProperty(name);
      }
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
      if (accentColor) localStorage.setItem(THEME_ACCENT_STORAGE_KEY, accentColor);
      else localStorage.removeItem(THEME_ACCENT_STORAGE_KEY);
    } catch {
      // Storage may be blocked; the theme still applies for this session.
    }
  }, [resolved, preference, accentColor]);

  useEffect(() => () => {
    if (themeFadeTimer.current !== null) {
      window.clearTimeout(themeFadeTimer.current);
      delete document.documentElement.dataset.themeSwitching;
    }
  }, []);

  const setTheme = useCallback((next: ThemeId) => setPreference(next), []);
  const setAccentColor = useCallback((next: string | null) => {
    setAccentColorState(next === null ? null : normalizeThemeColor(next));
  }, []);

  return { preference, resolved, setTheme, accentColor, setAccentColor };
}
