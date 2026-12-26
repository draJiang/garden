"use client";

import * as React from "react";
import Link from "next/link";
import { PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { YearGroup } from "@/lib/types";
import { ResizeHandle } from "./ResizeHandle";
import { SidebarNav } from "./SidebarNav";
import {
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  useWorkspace,
} from "./WorkspaceProvider";

interface AppShellProps {
  siteName?: string;
  aboutTitle: string;
  groups: YearGroup[];
  children: React.ReactNode;
}

export function AppShell({
  siteName = "Garden",
  aboutTitle,
  groups,
  children,
}: AppShellProps) {
  const {
    sidebarWidth,
    setSidebarWidth,
    resetSidebarWidth,
    sidebarCollapsed,
    toggleSidebarCollapsed,
    mobileDrawerOpen,
    setMobileDrawerOpen,
  } = useWorkspace();

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* Desktop persistent left sidebar */}
      {!sidebarCollapsed && (
        <div className="hidden lg:flex h-full shrink-0">
          <aside
            style={{ width: sidebarWidth }}
            className="flex h-full flex-col bg-sidebar text-sidebar-foreground"
          >
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-sidebar-border bg-muted/30 px-2.5">
              <Link
                href="/"
                className="truncate text-sm font-medium tracking-[-0.01em] text-foreground transition-opacity hover:opacity-80 select-none"
              >
                {siteName}
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon-compact"
                onClick={toggleSidebarCollapsed}
                aria-label="Collapse sidebar"
                title="Collapse sidebar (⌘/)"
                className="text-muted-foreground"
              >
                <PanelLeft className="size-4" />
              </Button>
            </div>
            <SidebarNav aboutTitle={aboutTitle} groups={groups} />
          </aside>
          <ResizeHandle
            ariaLabel="Resize sidebar"
            value={sidebarWidth}
            min={MIN_SIDEBAR_WIDTH}
            max={MAX_SIDEBAR_WIDTH}
            keyboardStep={24}
            onDragMove={(_clientX, startWidth, deltaX) => {
              setSidebarWidth(startWidth + deltaX);
            }}
            onStep={setSidebarWidth}
            onReset={resetSidebarWidth}
            className="bg-sidebar-border"
          />
        </div>
      )}

      {/* Mobile & tablet slide-over sidebar drawer */}
      <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
        <SheetContent side="left" className="p-0 lg:hidden">
          <SheetHeader>
            <SheetTitle>
              <Link
                href="/"
                onClick={() => setMobileDrawerOpen(false)}
                className="text-sm font-medium tracking-[-0.01em] text-foreground select-none"
              >
                {siteName}
              </Link>
            </SheetTitle>
            <SheetDescription>Browse posts and switch theme</SheetDescription>
          </SheetHeader>
          <SidebarNav
            aboutTitle={aboutTitle}
            groups={groups}
            onNavigate={() => setMobileDrawerOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}
