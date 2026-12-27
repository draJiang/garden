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
        className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-1 pb-4"
      >
        <div className="px-1.5 pb-2.5">
          <Link
            href="/"
            onClick={onNavigate}
            aria-current={isAboutActive ? "page" : undefined}
            className={cn(
              "flex min-h-8 w-full items-center rounded-lg px-2.5 py-1.5 text-[13.5px] transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              isAboutActive
                ? "bg-background font-medium text-foreground shadow-2xs ring-1 ring-border dark:bg-sidebar-accent dark:shadow-none dark:ring-white/8"
                : "text-foreground/80 hover:bg-sidebar-accent/60 hover:text-foreground",
            )}
          >
            <span className="truncate">{aboutTitle}</span>
          </Link>
        </div>

        {groups.length > 0 ? (
          <div
            aria-hidden="true"
            className="mx-4 mb-4 h-px shrink-0 bg-sidebar-border/75"
          />
        ) : null}

        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <section key={group.year}>
              <h2 className="mb-1.5 px-4 text-xs font-semibold tabular-nums text-foreground/70">
                {group.year}
              </h2>
              <ul className="flex flex-col gap-1 px-1.5">
                {group.posts.map((post) => {
                  const href = `/${post.slug}/`;
                  const active = pathname === normalizePath(href);
                  return (
                    <li key={post.slug}>
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex w-full flex-col rounded-lg px-2.5 py-2 transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                          active
                            ? "bg-background text-foreground shadow-2xs ring-1 ring-border dark:bg-sidebar-accent dark:shadow-none dark:ring-white/8"
                            : "text-foreground/80 hover:bg-sidebar-accent/60 hover:text-foreground",
                        )}
                      >
                        <span className="flex w-full min-w-0 items-center justify-between gap-2">
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-[13.5px] leading-[1.35]",
                              active ? "font-medium text-foreground" : "font-normal",
                            )}
                          >
                            {post.title}
                          </span>
                          {post.hasWhiteboard ? (
                            <Layers
                              aria-label="Has whiteboard"
                              className={cn(
                                "size-3.5 shrink-0 transition-colors",
                                active
                                  ? "text-foreground/65"
                                  : "text-muted-foreground/70 group-hover:text-muted-foreground",
                              )}
                            />
                          ) : null}
                        </span>
                        {post.monthDay ? (
                          <span
                            className={cn(
                              "mt-1 text-xs leading-none font-normal tabular-nums",
                              active
                                ? "text-muted-foreground"
                                : "text-muted-foreground/80",
                            )}
                          >
                            {post.monthDay}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </nav>

      <div className="mt-auto shrink-0">
        <div
          aria-hidden="true"
          className="mx-4 h-px bg-sidebar-border/75"
        />
        <div className="flex items-center px-4 py-3">
          <ThemeSwitcher />
        </div>
      </div>
    </div>
  );
}
