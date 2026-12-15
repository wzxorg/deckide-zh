import { memo, useDeferredValue } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { resolveMarkdownImageUrl } from '../utils/markdownUtils';
import { rehypeHtmlTables } from '../utils/rehypeHtmlTables';

interface MarkdownPreviewProps {
  content: string;
  workspaceId: string | null;
  filePath: string;
}

export const MarkdownPreview = memo(function MarkdownPreview({ content, workspaceId, filePath }: MarkdownPreviewProps) {
  const deferredContent = useDeferredValue(content);

  return (
    <div className="markdown-preview">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          rehypeHtmlTables,
          [rehypeKatex, { throwOnError: false, strict: 'ignore', errorColor: '#f14c4c' }]
        ]}
        components={{
          a: ({ node, ...props }) => {
            void node;
            return <a {...props} target="_blank" rel="noopener noreferrer" />;
          },
          img: ({ node, src, alt, ...props }) => {
            void node;
            return (
              <img
                {...props}
                src={resolveMarkdownImageUrl(src, workspaceId, filePath)}
                alt={alt ?? ''}
                loading="lazy"
              />
            );
          }
        }}
      >
        {deferredContent}
      </ReactMarkdown>
    </div>
  );
});
