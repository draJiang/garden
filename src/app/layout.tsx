import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ThemeScript } from "@/components/theme/ThemeScript";
import { AppShell } from "@/components/workspace/AppShell";
import { WorkspaceProvider } from "@/components/workspace/WorkspaceProvider";
import { getAboutPage, getPostsGroupedByYear } from "@/lib/content";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Garden",
    template: "%s — Garden",
  },
  description:
    "A calm personal website and digital garden styled after Quipu, pairing Markdown essays with optional JSON Canvas whiteboards.",
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const about = getAboutPage();
  const groups = getPostsGroupedByYear();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <ThemeProvider>
          <WorkspaceProvider>
            <AppShell
              siteName="Garden"
              aboutTitle={about.title}
              groups={groups}
            >
              {children}
            </AppShell>
          </WorkspaceProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
