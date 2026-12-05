import localFont from "next/font/local";

/**
 * Font tulisan tangan dimuat sesuai kebutuhan (preload: false); hanya font
 * yang dipilih pengguna yang diunduh browser. Font antarmuka dipreload.
 */
export const caveat = localFont({ src: "../fonts/caveat.woff2", weight: "400 700", display: "swap", preload: false });
export const kalam = localFont({ src: "../fonts/kalam.woff2", weight: "400", display: "swap", preload: false });
export const nanum = localFont({ src: "../fonts/nanum-pen.woff2", weight: "400", display: "swap", preload: false });
export const apple = localFont({ src: "../fonts/homemade-apple.woff2", weight: "400", display: "swap", preload: false });
export const reenie = localFont({ src: "../fonts/reenie-beanie.woff2", weight: "400", display: "swap", preload: false });
export const patrick = localFont({ src: "../fonts/patrick-hand.woff2", weight: "400", display: "swap", preload: false });
export const shadows = localFont({ src: "../fonts/shadows-into-light.woff2", weight: "400", display: "swap", preload: false });

export const jakarta = localFont({
  src: "../fonts/plus-jakarta-sans.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-jakarta",
});
