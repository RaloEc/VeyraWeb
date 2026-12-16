import React from 'react';
import { Calendar, Clock, Notebook } from 'lucide-react';
import type { AssistantEntityType } from '../../core/assistant/types';

export interface AssistantMessageContentProps {
  content: string;
  onSelectEvent?: (id: string) => void;
  onSelectReminder?: (id: string) => void;
  onSelectNote?: (id: string) => void;
}

const INLINE_TOKEN_RE =
  /(\[\[ref:(event|reminder|note):([^|\]]+)\|([^\]]+)\]\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;

function renderInlineChip(
  key: string,
  type: AssistantEntityType,
  id: string,
  title: string,
  onSelectEvent?: (id: string) => void,
  onSelectReminder?: (id: string) => void,
  onSelectNote?: (id: string) => void
) {
  const styles =
    type === 'event'
      ? {
          cls: 'text-blue-500 dark:text-blue-400 hover:bg-blue-500/10',
          icon: <Calendar className="w-3.5 h-3.5 shrink-0 inline-block -mt-0.5 mr-1" />,
        }
      : type === 'reminder'
        ? {
            cls: 'text-rose-500 dark:text-rose-400 hover:bg-rose-500/10',
            icon: <Clock className="w-3.5 h-3.5 shrink-0 inline-block -mt-0.5 mr-1" />,
          }
        : {
            cls: 'text-emerald-500 dark:text-emerald-400 hover:bg-emerald-500/10',
            icon: <Notebook className="w-3.5 h-3.5 shrink-0 inline-block -mt-0.5 mr-1" />,
          };

  return (
    <button
      key={key}
      type="button"
      onClick={() => {
        if (type === 'event') onSelectEvent?.(id);
        else if (type === 'reminder') onSelectReminder?.(id);
        else if (type === 'note') onSelectNote?.(id);
      }}
      className={`inline text-left font-medium px-1 py-0.5 -mx-0.5 rounded-md underline-offset-2 hover:underline transition-colors cursor-pointer ${styles.cls}`}
    >
      {styles.icon}
      <span className="break-words">{title}</span>
    </button>
  );
}

function renderInlineTokens(
  text: string,
  keyPrefix: string,
  onSelectEvent?: (id: string) => void,
  onSelectReminder?: (id: string) => void,
  onSelectNote?: (id: string) => void
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(INLINE_TOKEN_RE.source, 'g');

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const tokenKey = `${keyPrefix}-${match.index}`;

    if (match[2] && match[3] && match[4]) {
      nodes.push(
        renderInlineChip(
          tokenKey,
          match[2] as AssistantEntityType,
          match[3],
          match[4],
          onSelectEvent,
          onSelectReminder,
          onSelectNote
        )
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={tokenKey} className="font-semibold text-veyra-text">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={tokenKey} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={tokenKey}
          className="px-1 py-0.5 rounded bg-veyra-canvas/80 border border-veyra-border/60 font-mono text-[0.75em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export const AssistantMessageContent: React.FC<AssistantMessageContentProps> = ({
  content,
  onSelectEvent,
  onSelectReminder,
  onSelectNote,
}) => {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; text: string; key: string }> = [];
  let listOrdered = false;

  const flushList = (flushKey: string) => {
    if (listItems.length === 0) return;
    if (listOrdered) {
      blocks.push(
        <ol key={flushKey} className="list-decimal pl-5 space-y-1.5 my-1">
          {listItems.map((it) => (
            <li key={it.key} className="leading-relaxed">
              {renderInlineTokens(it.text, it.key, onSelectEvent, onSelectReminder, onSelectNote)}
            </li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={flushKey} className="list-disc pl-4 space-y-1.5 my-1 marker:text-accent/80">
          {listItems.map((it) => (
            <li key={it.key} className="leading-relaxed">
              {renderInlineTokens(it.text, it.key, onSelectEvent, onSelectReminder, onSelectNote)}
            </li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(trimmed);

    if (bulletMatch) {
      if (listItems.length > 0 && listOrdered) flushList(`list-${idx}`);
      listOrdered = false;
      listItems.push({ ordered: false, text: bulletMatch[1], key: `li-${idx}` });
      return;
    }

    if (orderedMatch) {
      if (listItems.length > 0 && !listOrdered) flushList(`list-${idx}`);
      listOrdered = true;
      listItems.push({ ordered: true, text: orderedMatch[1], key: `li-${idx}` });
      return;
    }

    flushList(`list-before-${idx}`);

    if (!trimmed) {
      return;
    }

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${idx}`} className="font-semibold text-veyra-text mt-1.5 mb-0.5">
          {renderInlineTokens(
            headingMatch[1],
            `h-${idx}`,
            onSelectEvent,
            onSelectReminder,
            onSelectNote
          )}
        </p>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineTokens(trimmed, `p-${idx}`, onSelectEvent, onSelectReminder, onSelectNote)}
      </p>
    );
  });

  flushList('list-end');

  return <div className="space-y-1.5">{blocks}</div>;
};
