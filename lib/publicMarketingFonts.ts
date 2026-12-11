import { preload } from "react-dom";

export const publicDisplayFont = { variable: "public-display-font" };

/** Preload the Latin faces only in shells that use the display font. */
export function PublicDisplayFontPreloads() {
  const options = { as: "font", type: "font/woff2", crossOrigin: "anonymous" } as const;
  preload("/fonts/application/playfair-display-1.203-latin.woff2", options);
  preload("/fonts/application/playfair-display-1.203-italic-latin.woff2", options);
  return null;
}
