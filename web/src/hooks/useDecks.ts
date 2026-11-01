import { useCallback, useEffect, useState } from 'react';
import type { Deck } from '../types';
import {
  listDecks,
  createDeck as apiCreateDeck,
  deleteDeck as apiDeleteDeck,
  saveDeckOrder as apiSaveDeckOrder,
  createTerminal as apiCreateTerminal,
  deleteTerminal as apiDeleteTerminal,
  listTerminals
} from '../api';
import { getErrorMessage, createEmptyDeckState } from '../utils';

interface UseDecksProps {
  setStatusMessage: (message: string) => void;
  initializeDeckStates: (deckIds: string[]) => void;
  updateDeckState: (deckId: string, updater: (state: import('../types').DeckState) => import('../types').DeckState) => void;
  setDeckStates: React.Dispatch<React.SetStateAction<Record<string, import('../types').DeckState>>>;
  initialDeckIds?: string[];
}

export const useDecks = ({
  setStatusMessage,
  initializeDeckStates,
  updateDeckState,
  setDeckStates,
  initialDeckIds
}: UseDecksProps) => {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [activeDeckIds, setActiveDeckIds] = useState<string[]>(initialDeckIds ?? []);

  useEffect(() => {
    let alive = true;
    listDecks()
      .then((data) => {
        if (!alive) return;
        setDecks(data);
        initializeDeckStates(data.map((deck) => deck.id));
        // Load terminals for all decks upfront
        data.forEach((deck) => {
          listTerminals(deck.id)
            .then((sessions) => {
              if (!alive) return;
              updateDeckState(deck.id, (state) => ({ ...state, terminals: sessions }));
            })
            .catch(() => undefined); // silent — deck just shows empty until retry
        });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setStatusMessage(`无法获取终端组: ${getErrorMessage(error)}`);
      });

    return () => {
      alive = false;
    };
  }, [setStatusMessage, initializeDeckStates, updateDeckState]);

  useEffect(() => {
    if (decks.length === 0) return;
    const validIds = activeDeckIds.filter((id) => decks.some((deck) => deck.id === id));
    if (validIds.length === activeDeckIds.length && validIds.length > 0) return;
    if (validIds.length > 0) {
      setActiveDeckIds(validIds);
    } else if (decks[0]) {
      setActiveDeckIds([decks[0].id]);
    }
  }, [decks, activeDeckIds]);

  const handleCreateDeck = useCallback(
    async (name: string, workspaceId: string) => {
      try {
        const deck = await apiCreateDeck(name, workspaceId);
        setDecks((prev) => [...prev, deck]);
        setActiveDeckIds((prev) => [...prev.filter((id) => id !== deck.id), deck.id]);
        setDeckStates((prev) => ({
          ...prev,
          [deck.id]: createEmptyDeckState()
        }));
        return deck;
      } catch (error: unknown) {
        setStatusMessage(
          `创建终端组失败: ${getErrorMessage(error)}`
        );
        return null;
      }
    },
    [setStatusMessage, setDeckStates]
  );

  const handleDeleteDeck = useCallback(
    async (deckId: string) => {
      try {
        await apiDeleteDeck(deckId);
        setDecks((prev) => prev.filter((d) => d.id !== deckId));
        setActiveDeckIds((prev) => prev.filter((id) => id !== deckId));
        setDeckStates((prev) => {
          const next = { ...prev };
          delete next[deckId];
          return next;
        });
      } catch (error: unknown) {
        setStatusMessage(
          `删除终端组失败: ${getErrorMessage(error)}`
        );
      }
    },
    [setStatusMessage, setDeckStates]
  );

  const handleReorderDecks = useCallback(
    (reorder: (prev: Deck[]) => Deck[]) => {
      setDecks((prev) => {
        const next = reorder(prev);
        apiSaveDeckOrder(next.map((d) => d.id)).catch(() => undefined);
        return next;
      });
    },
    []
  );

  const handleCreateTerminal = useCallback(
    async (deckId: string, _terminalsCount: number, command?: string, customTitle?: string) => {
      try {
        const session = await apiCreateTerminal(deckId, customTitle, command);
        updateDeckState(deckId, (state) => ({
          ...state,
          terminals: [...state.terminals, { id: session.id, title: session.title }]
        }));
      } catch (error: unknown) {
        setStatusMessage(
          `无法启动终端: ${getErrorMessage(error)}`
        );
      }
    },
    [updateDeckState, setStatusMessage]
  );

  const handleDeleteTerminal = useCallback(
    async (deckId: string, terminalId: string) => {
      try {
        await apiDeleteTerminal(terminalId);
        updateDeckState(deckId, (state) => ({
          ...state,
          terminals: state.terminals.filter((t) => t.id !== terminalId)
        }));
      } catch (error: unknown) {
        setStatusMessage(
          `无法删除终端: ${getErrorMessage(error)}`
        );
      }
    },
    [updateDeckState, setStatusMessage]
  );

  const handleRemoveTerminalLocal = useCallback(
    (deckId: string, terminalId: string) => {
      updateDeckState(deckId, (state) => ({
        ...state,
        terminals: state.terminals.filter((t) => t.id !== terminalId)
      }));
    },
    [updateDeckState]
  );

  return {
    decks,
    activeDeckIds,
    setActiveDeckIds,
    handleCreateDeck,
    handleDeleteDeck,
    handleReorderDecks,
    handleCreateTerminal,
    handleDeleteTerminal,
    handleRemoveTerminalLocal
  };
};
