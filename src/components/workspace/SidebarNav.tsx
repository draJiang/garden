"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Layers } from "lucide-react";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import type { YearGroup } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  aboutTitle: string;
  groups: YearGroup[];
  onNavigate?: () => void;
}

function normalizePath(path: string) {
  if (!path || path === "/") return "/";
  return path.replace(/\/+$/, "");
}

export function SidebarNav({ aboutTitle, groups, onNavigate }: SidebarNavProps) {
  const pathname = normalizePath(usePathname() || "/");
  const isAboutActive = pathname === "/";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav
        aria-label="Blog navigation"
        className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2"
      >
        <Link
          href="/"
          onClick={onNavigate}
          aria-current={isAboutActive ? "page" : undefined}
          className={cn(
            "flex min-h-8 w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
            isAboutActive
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
          )}
        >
          <span className="truncate">{aboutTitle}</span>
        </Link>

        {groups.map((group) => (
          <div key={group.year} className="mt-4">
            <h2 className="mb-1 px-2.5 text-xs font-medium tabular-nums text-muted-foreground">
              {group.year}
            </h2>
            <ul className="flex flex-col gap-0.5">
              {group.posts.map((post) => {
                const href = `/posts/${post.slug}`;
                const active = pathname === href;
                return (
                  <li key={post.slug}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex w-full flex-col gap-0.5 rounded-md px-2.5 py-1.5 text-sm transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                      )}
                    >
                      <span className="flex w-full min-w-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "min-w-0 truncate leading-snug",
                            active && "font-medium",
                          )}
                        >
                          {post.title}
                        </span>
                        {post.hasWhiteboard ? (
                          <Layers
                            aria-label="Has whiteboard"
                            className="size-3.5 shrink-0 text-muted-foreground/75"
                          />
                        ) : null}
                      </span>
                      {post.monthDay ? (
                        <span className="text-xs leading-tight font-normal tabular-nums text-muted-foreground/75">
                          {post.monthDay}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-auto shrink-0 border-t border-sidebar-border p-2">
        <ThemeSwitcher />
      </div>
    </div>
  );
}
