import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { barlow, barlowCondensed } from "../lib/brand-fonts";

export const metadata: Metadata = {
  title: "repin API",
  description: "repin application API",
};

export const viewport: Viewport = {
  themeColor: "#FFFAF4",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={`${barlow.variable} ${barlowCondensed.variable}`} lang="en">
      <body>{children}</body>
    </html>
  );
}
