"use client";

import * as React from "react";

const STORAGE_KEYS = {
  sidebarWidth: "garden:sidebar-width:v1",
  sidebarCollapsed: "garden:sidebar-collapsed:v1",
  splitRatio: "garden:split-ratio:v1",
} as const;

// Matches the shadcn/ui Sidebar mobile / Tailwind preset (18rem / w-72).
export const DEFAULT_SIDEBAR_WIDTH = 288;
export const MIN_SIDEBAR_WIDTH = 180;
export const MAX_SIDEBAR_WIDTH = 420;

export const DEFAULT_SPLIT_RATIO = 0.5;
export const MIN_SPLIT_RATIO = 0.28;
export const MAX_SPLIT_RATIO = 0.72;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function readNumber(key: string, fallback: number, min: number, max: number) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return fallback;
    return clamp(parsed, min, max);
  } catch {
    return fallback;
  }
}

interface WorkspaceContextValue {
  sidebarWidth: number;
  setSidebarWidth: (width: number) => void;
  resetSidebarWidth: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  splitRatio: number;
  setSplitRatio: (ratio: number) => void;
  resetSplitRatio: () => void;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [sidebarWidth, setSidebarWidthState] = React.useState(
    DEFAULT_SIDEBAR_WIDTH,
  );
  const [sidebarCollapsed, setSidebarCollapsedState] = React.useState(false);
  const [splitRatio, setSplitRatioState] = React.useState(DEFAULT_SPLIT_RATIO);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);

  React.useEffect(() => {
    setSidebarWidthState(
      readNumber(
        STORAGE_KEYS.sidebarWidth,
        DEFAULT_SIDEBAR_WIDTH,
        MIN_SIDEBAR_WIDTH,
        MAX_SIDEBAR_WIDTH,
      ),
    );
    setSplitRatioState(
      readNumber(
        STORAGE_KEYS.splitRatio,
        DEFAULT_SPLIT_RATIO,
        MIN_SPLIT_RATIO,
        MAX_SPLIT_RATIO,
      ),
    );
    try {
      const collapsed = localStorage.getItem(STORAGE_KEYS.sidebarCollapsed);
      if (collapsed === "true") setSidebarCollapsedState(true);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const setSidebarWidth = React.useCallback((next: number) => {
    const clamped = Math.round(clamp(next, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH));
    setSidebarWidthState(clamped);
    try {
      localStorage.setItem(STORAGE_KEYS.sidebarWidth, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const resetSidebarWidth = React.useCallback(() => {
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
  }, [setSidebarWidth]);

  const setSidebarCollapsed = React.useCallback((next: boolean) => {
    setSidebarCollapsedState(next);
    try {
      localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, String(next));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const toggleSidebarCollapsed = React.useCallback(() => {
    setSidebarCollapsedState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  const setSplitRatio = React.useCallback((next: number) => {
    const clamped = clamp(next, MIN_SPLIT_RATIO, MAX_SPLIT_RATIO);
    setSplitRatioState(clamped);
    try {
      localStorage.setItem(STORAGE_KEYS.splitRatio, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const resetSplitRatio = React.useCallback(() => {
    setSplitRatio(DEFAULT_SPLIT_RATIO);
  }, [setSplitRatio]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "/") {
        const target = event.target as HTMLElement | null;
        const isInput =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);
        if (isInput) return;
        event.preventDefault();
        if (window.matchMedia("(min-width: 1024px)").matches) {
          toggleSidebarCollapsed();
        } else {
          setMobileDrawerOpen((open) => !open);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebarCollapsed]);

  const value = React.useMemo(
    () => ({
      sidebarWidth,
      setSidebarWidth,
      resetSidebarWidth,
      sidebarCollapsed,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
      splitRatio,
      setSplitRatio,
      resetSplitRatio,
      mobileDrawerOpen,
      setMobileDrawerOpen,
    }),
    [
      sidebarWidth,
      setSidebarWidth,
      resetSidebarWidth,
      sidebarCollapsed,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
      splitRatio,
      setSplitRatio,
      resetSplitRatio,
      mobileDrawerOpen,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const context = React.useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return context;
}
