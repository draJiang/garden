"use client";

import * as React from "react";
import { FileText, Highlighter } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { createRemarkMentionsPlugin } from "@/lib/mentions";
import type {
  MentionCatalog,
  MentionTarget,
  MentionTargetKind,
} from "@/lib/types";

export interface ArticleViewProps {
  title: string;
  date?: string;
  content: string;
  isAbout?: boolean;
  mentions?: MentionCatalog;
  onOpenMention?: (target: MentionTarget) => void;
}

interface MentionAnchorProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  "data-mention-key"?: string;
  "data-mention-kind"?: MentionTargetKind;
  "data-mention-label"?: string;
  "data-mention-missing"?: string;
}

/**
 * Swap-in boundary for Quipu's shared document/editor styles.
 * Supports Obsidian `[[Wikilinks]]`, Quipu `readspace-reference:` links, and
 * `#id` mention chips wired to locate or insert cards on the companion whiteboard.
 */
export function ArticleView({
  title,
  date,
  content,
  isAbout,
  mentions,
  onOpenMention,
}: ArticleViewProps) {
  const catalog = React.useMemo(() => mentions ?? {}, [mentions]);
  const remarkPlugins = React.useMemo(
    () => [remarkGfm, createRemarkMentionsPlugin(catalog)],
    [catalog],
  );

  const components = React.useMemo<Components>(
    () => ({
      a(props) {
        const {
          href,
          children,
          "data-mention-key": mentionKey,
          "data-mention-kind": mentionKind,
          "data-mention-label": mentionLabel,
          "data-mention-missing": mentionMissing,
          ...rest
        } = props as MentionAnchorProps;

        if (mentionKey !== undefined || mentionMissing === "true") {
          const target = mentionKey ? catalog[mentionKey] : undefined;
          const kind: MentionTargetKind =
            target?.kind ??
            (mentionKind === "highlight" ? "highlight" : "note");
          const Icon = kind === "highlight" ? Highlighter : FileText;
          const displayLabel = mentionLabel || target?.label || children;

          if (!target || mentionMissing === "true") {
            return (
              <span
                className="quipu-reference-chip"
                data-reference-missing="true"
                data-mention-kind={kind}
                title="Target unavailable"
              >
                <Icon aria-hidden="true" className="quipu-reference-chip-icon" />
                <span className="max-w-72 truncate">{displayLabel}</span>
              </span>
            );
          }

          const hint =
            kind === "highlight" && target.source
              ? `${target.source} — Locate or insert on whiteboard`
              : `${target.title} — Locate or insert on whiteboard`;

          return (
            <button
              type="button"
              className="quipu-reference-chip"
              data-mention-key={target.key}
              data-mention-kind={kind}
              title={hint}
              onClick={() => onOpenMention?.(target)}
            >
              <Icon aria-hidden="true" className="quipu-reference-chip-icon" />
              <span className="max-w-72 truncate">{displayLabel}</span>
            </button>
          );
        }

        const isExternal =
          typeof href === "string" && /^https?:\/\//i.test(href);
        return (
          <a
            href={href}
            {...(isExternal
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            {...rest}
          >
            {children}
          </a>
        );
      },
    }),
    [catalog, onOpenMention],
  );

  return (
    <div className="h-full w-full overflow-y-auto bg-background">
      <article className="mx-auto w-full max-w-[720px] px-5 py-8 md:px-10 md:py-12">
        <header className="mb-8">
          <h1 className="text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-foreground md:text-[2rem]">
            {title}
          </h1>
          {!isAbout && date ? (
            <time
              dateTime={date}
              className="mt-2 block text-xs tabular-nums text-muted-foreground"
            >
              {date}
            </time>
          ) : null}
        </header>
        <div className="garden-prose">
          <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
            {content}
          </ReactMarkdown>
        </div>
      </article>
    </div>
  );
}
