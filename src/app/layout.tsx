import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";
import { APP_NAME } from "@/lib/config";
import { env } from "@/lib/env";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const themeBootstrap = `try{var r=document.documentElement,t=localStorage.getItem('daymark-theme')||'system';r.classList.remove('system','light','dark');r.classList.add(t)}catch{document.documentElement.classList.add('system')}`;

export const metadata: Metadata = { title: APP_NAME, description: "A calm place to plan your work.", metadataBase: new URL(env.AUTH_URL) };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#FAFAF8" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="system" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head><body className={`${geist.variable} ${geistMono.variable}`}><Providers><AppShell>{children}</AppShell></Providers></body></html>;
}
