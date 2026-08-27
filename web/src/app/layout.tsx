import type { Metadata, Viewport } from "next";
import { DataProvider } from "@/components/data-provider";
import "./globals.css";
import "./auth.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://cell-diary.vercel.app"),
  title: { default: "显微日记", template: "%s · 显微日记" },
  description: "让真实 Cell、记录、求助、Outcome 与 Protocol 连成可复用的实验知识。",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#163f33" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><DataProvider>{children}</DataProvider></body></html>;
}
