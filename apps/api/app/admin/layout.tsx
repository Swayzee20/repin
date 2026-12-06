import type { CSSProperties, ReactNode } from "react";

import { barlow, barlowCondensed } from "../../lib/brand-fonts";
import { colors, themeCssVars } from "../../lib/theme";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${barlowCondensed.variable} ${barlow.variable}`}
      style={{
        ...themeCssVars(),
        "--rp-font-display": "var(--font-barlow-condensed), 'Barlow Condensed', sans-serif",
        "--rp-font-body": "var(--font-barlow), Barlow, ui-sans-serif, sans-serif",
        colorScheme: "light",
        minHeight: "100vh",
      } as CSSProperties}
    >
      <style>{`html, body { margin: 0; background: ${colors.background}; }`}</style>
      {children}
    </div>
  );
}
