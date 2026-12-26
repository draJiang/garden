import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export interface ArticleViewProps {
  title: string;
  date?: string;
  content: string;
  isAbout?: boolean;
}

/**
 * Swap-in boundary for Quipu's shared document/editor styles.
 * Keep this component decoupled from layout chrome so Quipu's renderer can drop in later.
 */
export function ArticleView({ title, date, content, isAbout }: ArticleViewProps) {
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
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </article>
    </div>
  );
}
