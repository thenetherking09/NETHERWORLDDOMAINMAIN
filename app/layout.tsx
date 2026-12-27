import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Netherworld Castle", template: "%s | Netherworld Castle" },
  description: "An immersive Gothic royal castle of halls, galleries, private chambers and the Imperial Sanctum.",
  applicationName: "Netherworld Castle",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#080809",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
