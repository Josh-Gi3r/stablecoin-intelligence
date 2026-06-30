import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

export type MarkdownBodyProps = {
  children: string;
  components?: Components;
  // Opt-in raw HTML pass-through. Default is FALSE because rehype-raw allows
  // <script> / event handlers to execute — never enable for any content path
  // that isn't fully under our control. remark-gfm covers tables, lists,
  // fenced code, autolinks etc. without needing raw HTML.
  allowHtml?: boolean;
};

export default function MarkdownBody({
  children,
  components,
  allowHtml = false,
}: MarkdownBodyProps) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={allowHtml ? [rehypeRaw] : []}
      components={components}
    >
      {children}
    </ReactMarkdown>
  );
}
