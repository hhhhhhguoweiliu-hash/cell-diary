import type { Metadata, Viewport } from "next";
import { DataProvider } from "@/components/data-provider";
import "./globals.css";
import "./feature-additions.css";
import "./form-controls.css";
import "./product-ux.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://cell-diary.vercel.app"),
  title: { default: "显微日记", template: "%s · 显微日记" },
  description: "让真实 Cell、记录、求助、Outcome、Protocol、社区经验与 AI 辅助连成可复用的实验知识。",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#163f33" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><DataProvider>{children}</DataProvider></body></html>;
}
