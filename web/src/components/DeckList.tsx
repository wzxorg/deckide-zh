import clsx from 'clsx';

interface DeckListItem {
  id: string;
  name: string;
  path: string;
}

interface DeckListProps {
  decks: DeckListItem[];
  activeDeckId: string | null;
  onSelect: (deckId: string) => void;
  onCreate: () => void;
  onDelete: (deckId: string) => void;
}

const LABEL_DECK = '终端组';
const LABEL_MULTI = '可创建多个';
const LABEL_CREATE = '创建终端组';
const LABEL_EMPTY = '暂无终端组。';
const LABEL_DELETE = '删除';
const LABEL_CONFIRM = '确定删除此终端组吗？';

export function DeckList({
  decks,
  activeDeckId,
  onSelect,
  onCreate,
  onDelete
}: DeckListProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <div className="panel-title">{LABEL_DECK}</div>
          <div className="panel-subtitle">{LABEL_MULTI}</div>
        </div>
        <div className="flex gap-2 items-center">
          <button
            type="button"
            className="border border-border bg-transparent text-ink px-2.5 py-1 text-xs rounded-[2px] cursor-pointer hover:bg-list-hover disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={onCreate}
          >
            {LABEL_CREATE}
          </button>
        </div>
      </div>
      <div className="panel-body flex flex-col gap-2 p-3">
        {decks.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted text-[13px] p-5">{LABEL_EMPTY}</div>
        ) : (
          decks.map((deck) => (
            <div
              key={deck.id}
              className={clsx(
                'w-full text-left p-3 border border-border bg-panel text-ink cursor-pointer grid gap-1 transition-colors hover:bg-list-hover',
                deck.id === activeDeckId && 'bg-list-active border-accent'
              )}
              onClick={() => onSelect(deck.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(deck.id); }}
              role="button"
              tabIndex={0}
            >
              <div className="flex items-center justify-between">
                <div className="font-semibold">{deck.name}</div>
                <button
                  type="button"
                  className="text-[11px] text-muted hover:text-red-400 px-1.5 py-0.5 rounded-[2px] hover:bg-red-400/10 transition-colors"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm(LABEL_CONFIRM)) {
                      onDelete(deck.id);
                    }
                  }}
                >
                  {LABEL_DELETE}
                </button>
              </div>
              <div className="font-mono text-xs text-muted">{deck.path}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
