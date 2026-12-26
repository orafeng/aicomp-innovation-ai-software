import { useCallback } from "react";
import { PALETTES, type ResolvedTheme, type ThemeId } from "../../core/themes";

/**
 * Compact light/dark switch for the window top bar.
 *
 * The control shows the active state: a crescent on the left means dark mode,
 * while the plain disc on the right means light mode. The native checkbox stays
 * in the tab order and carries the switch semantics; the artwork is decorative.
 */
export default function ThemeToggle({
  resolved,
  onChange,
}: {
  resolved: ResolvedTheme;
  onChange: (next: ThemeId) => void;
}) {
  const dark = PALETTES[resolved].scheme === "dark";
  const toggle = useCallback(() => {
    onChange(dark ? "light" : "dark");
  }, [dark, onChange]);

  return (
    <div className="theme-toggle">
      <label className="switch-label">
        <input
          type="checkbox"
          className="checkbox"
          checked={dark}
          onChange={toggle}
          role="switch"
          aria-label={dark ? "切换到浅色主题" : "切换到深色主题"}
          aria-checked={dark}
          title={dark ? "切换到浅色主题" : "切换到深色主题"}
        />
        <span className="slider" aria-hidden="true">
          <span className="knob" aria-hidden="true">
            <span className="knob-bite" />
          </span>
        </span>
      </label>
    </div>
  );
}
