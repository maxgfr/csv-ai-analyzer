"use client";

import { useDeferredValue, type ComponentPropsWithoutRef } from "react";
import ReactMarkdown, { type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

// Single dollars are currency ("$1,200 to $5,000"), not math: inline math needs $$…$$
const remarkPlugins: Options["remarkPlugins"] = [
  remarkGfm,
  [remarkMath, { singleDollarTextMath: false }],
];
const rehypePlugins = [rehypeHighlight, rehypeKatex];

/** Fenced code blocks and inline code spans, left untouched by the LaTeX rewrite. */
const CODE = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)/g;

/**
 * Normalize LaTeX delimiters so remark-math can parse them.
 * remark-math (single dollars disabled) recognises `$$...$$` only.
 * Many LLMs emit `\[...\]` (display) / `\(...\)` (inline) or even
 * bare `[ ... ]` blocks that contain LaTeX commands — convert them all,
 * except inside code.
 */
export function preprocessLaTeX(content: string): string {
  return content
    .split(CODE)
    .map((part, i) => (i % 2 === 1 ? part : convertLaTeX(part)))
    .join("");
}

function convertLaTeX(text: string): string {
  // \[...\]  →  $$...$$
  let result = text.replace(
    /\\\[([\s\S]*?)\\\]/g,
    (_m, inner: string) => `$$${inner}$$`,
  );
  // \(...\)  →  $$...$$ (inline math needs two dollars)
  result = result.replace(
    /\\\(([\s\S]*?)\\\)/g,
    (_m, inner: string) => `$$${inner}$$`,
  );
  // Bare [ ... ] on its own line that contains obvious LaTeX commands
  result = result.replace(
    /^\[\s*(\\(?:text|frac|sqrt|sum|prod|int|left|right|bar|hat|vec|mathbb|mathrm|operatorname)\b[\s\S]*?)\s*\]$/gm,
    (_m, inner: string) => `$$${inner}$$`,
  );
  return result;
}

type MdProps<
  T extends
    | "h1"
    | "h2"
    | "h3"
    | "p"
    | "ul"
    | "ol"
    | "li"
    | "strong"
    | "em"
    | "code"
    | "pre"
    | "table"
    | "thead"
    | "th"
    | "td"
    | "blockquote"
    | "a"
    | "hr",
> = ComponentPropsWithoutRef<T> & { node?: unknown };

/** react-markdown passes its AST `node`: never forward it to the DOM. */
function withoutNode<P extends { node?: unknown }>(props: P): Omit<P, "node"> {
  const rest = { ...props };
  delete rest.node;
  return rest;
}

// Stable component map — extracted to module level so ReactMarkdown
// doesn't reconcile a new object on every streaming chunk.
const mdComponents = {
  h1: (props: MdProps<"h1">) => (
    <h1
      className="mt-4 mb-2 text-base font-semibold first:mt-0"
      {...withoutNode(props)}
    />
  ),
  h2: (props: MdProps<"h2">) => (
    <h2
      className="mt-4 mb-1.5 text-sm font-semibold first:mt-0"
      {...withoutNode(props)}
    />
  ),
  h3: (props: MdProps<"h3">) => (
    <h3
      className="text-ui mt-3 mb-1 font-semibold first:mt-0"
      {...withoutNode(props)}
    />
  ),
  p: (props: MdProps<"p">) => (
    <p className="mb-2 last:mb-0" {...withoutNode(props)} />
  ),
  ul: (props: MdProps<"ul">) => (
    <ul className="mb-2 ml-4 list-disc space-y-1" {...withoutNode(props)} />
  ),
  ol: (props: MdProps<"ol">) => (
    <ol className="mb-2 ml-4 list-decimal space-y-1" {...withoutNode(props)} />
  ),
  li: (props: MdProps<"li">) => <li {...withoutNode(props)} />,
  strong: (props: MdProps<"strong">) => (
    <strong className="font-semibold" {...withoutNode(props)} />
  ),
  em: (props: MdProps<"em">) => <em {...withoutNode(props)} />,
  code: ({ className: codeClassName, children, ...props }: MdProps<"code">) => {
    const isInline = !codeClassName;
    if (isInline) {
      return (
        <code
          className="bg-selected rounded px-1 py-0.5 text-[0.92em]"
          {...withoutNode(props)}
        >
          {children}
        </code>
      );
    }
    return (
      <code className={codeClassName} {...withoutNode(props)}>
        {children}
      </code>
    );
  },
  pre: (props: MdProps<"pre">) => (
    <pre
      className="border-line bg-panel mb-3 overflow-x-auto rounded-lg border p-3 text-xs"
      {...withoutNode(props)}
    />
  ),
  table: (props: MdProps<"table">) => (
    <div className="mb-3 overflow-x-auto">
      <table
        className="min-w-full border-collapse text-xs tabular-nums"
        {...withoutNode(props)}
      />
    </div>
  ),
  thead: (props: MdProps<"thead">) => (
    <thead className="border-line-strong border-b" {...withoutNode(props)} />
  ),
  th: (props: MdProps<"th">) => (
    <th
      className="px-2 py-1.5 text-left font-medium first:pl-0"
      {...withoutNode(props)}
    />
  ),
  td: (props: MdProps<"td">) => (
    <td
      className="border-line text-muted border-t px-2 py-1.5 first:pl-0"
      {...withoutNode(props)}
    />
  ),
  blockquote: (props: MdProps<"blockquote">) => (
    <blockquote
      className="border-line-strong text-muted mb-2 border-l pl-3"
      {...withoutNode(props)}
    />
  ),
  a: (props: MdProps<"a">) => (
    <a
      className="text-accent underline underline-offset-2"
      target="_blank"
      rel="noopener noreferrer"
      {...withoutNode(props)}
    />
  ),
  hr: (props: MdProps<"hr">) => (
    <hr className="border-line my-3" {...withoutNode(props)} />
  ),
};

interface MarkdownRendererProps {
  content: string;
  className?: string;
  isStreaming?: boolean;
}

export function MarkdownRenderer({
  content,
  className = "",
  isStreaming = false,
}: MarkdownRendererProps) {
  const deferred = useDeferredValue(content);
  const processed = preprocessLaTeX(deferred);

  return (
    <div
      className={`markdown-body text-ui leading-relaxed wrap-anywhere ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={mdComponents}
      >
        {processed}
      </ReactMarkdown>
      {isStreaming && content && (
        <span className="bg-foreground ml-0.5 inline-block h-3.5 w-1.5 animate-pulse align-middle" />
      )}
    </div>
  );
}
