/**
 * As preferencias dos cartoes neste aparelho.
 *
 * Ficam no `localStorage`, como o tema e a chave de "exigir acertos": sao do
 * aparelho, nao do estudo, e precisam de leitura imediata - a sessao de
 * revisao nao pode esperar o IndexedDB responder para saber se mostra dois ou
 * quatro botoes. Os limites e as leituras desconfiadas vem de
 * `domain/cards/settings.ts`; aqui e so o vai e vem do armazenamento.
 */
import { useCallback, useEffect, useState } from 'react';
import { readString, writeString } from '../../app/storage.ts';
import { readCardSettings } from '../../domain/cards/settings.ts';
import type { AnswerMode, CardSettings } from '../../domain/cards/settings.ts';

export const ANSWER_MODE_KEY = 'studyflow.cards.answerMode';
export const RETENTION_KEY = 'studyflow.cards.targetRetention';
export const NEW_PER_DAY_KEY = 'studyflow.cards.newPerDay';

/**
 * Se a explicacao dos quatro botoes ja apareceu sozinha alguma vez.
 *
 * Ela e mostrada uma unica vez, na primeira sessao em que a pessoa usa o modo
 * de quatro botoes - depois disso so pelo "?" da propria sessao. Fica no
 * aparelho: e sobre o que **esta pessoa, aqui,** ja viu na tela, e nao sobre
 * o estudo. Sincronizar isso faria a ajuda sumir num celular por causa do
 * outro.
 */
export const HELP_SEEN_KEY = 'studyflow.cards.helpSeen';

/**
 * O ultimo baralho em que a pessoa criou um cartao.
 *
 * Fica no aparelho, como as outras preferencias: e sobre o que **esta pessoa,
 * aqui,** estava fazendo, e sincronizar isso trocaria o baralho escolhido num
 * celular por causa do outro. Quem le confere se o baralho ainda existe - ele
 * pode ter sido excluido desde a ultima vez.
 */
export const LAST_DECK_KEY = 'studyflow.cards.lastDeck';

export function readLastDeck(decks: readonly { id: string }[]): string | null {
  const id = readString(LAST_DECK_KEY);
  if (id === null) return null;

  return decks.some((deck) => deck.id === id) ? id : null;
}

export function writeLastDeck(deckId: string): void {
  writeString(LAST_DECK_KEY, deckId);
}

/** Avisa as outras telas abertas no mesmo app que a preferencia mudou. */
const CHANGED_EVENT = 'studyflow:cardsettings';

export function loadCardSettings(): CardSettings {
  return readCardSettings({
    answerMode: readString(ANSWER_MODE_KEY),
    targetRetention: readString(RETENTION_KEY),
    newPerDay: readString(NEW_PER_DAY_KEY),
  });
}

export function saveCardSettings(patch: Partial<CardSettings>): CardSettings {
  if (patch.answerMode !== undefined) writeString(ANSWER_MODE_KEY, patch.answerMode);
  if (patch.targetRetention !== undefined) {
    writeString(RETENTION_KEY, String(patch.targetRetention));
  }
  if (patch.newPerDay !== undefined) writeString(NEW_PER_DAY_KEY, String(patch.newPerDay));

  const next = loadCardSettings();
  window.dispatchEvent(new Event(CHANGED_EVENT));

  return next;
}

export function hasSeenRatingHelp(): boolean {
  return readString(HELP_SEEN_KEY) === '1';
}

export function markRatingHelpSeen(): void {
  writeString(HELP_SEEN_KEY, '1');
}

export interface CardSettingsState extends CardSettings {
  setAnswerMode: (mode: AnswerMode) => void;
  setTargetRetention: (retention: number) => void;
  setNewPerDay: (value: number) => void;
}

/**
 * As preferencias, sempre em dia.
 *
 * O evento proprio existe porque duas telas podem estar montadas ao mesmo
 * tempo (os Ajustes e a conta de cartoes pendentes da aba Hoje): mudar o
 * limite diario nos Ajustes tem que mudar o numero da outra na hora.
 */
export function useCardSettings(): CardSettingsState {
  const [settings, setSettings] = useState<CardSettings>(loadCardSettings);

  useEffect(() => {
    const sync = () => setSettings(loadCardSettings());

    window.addEventListener(CHANGED_EVENT, sync);
    // `storage` cobre a mesma conta aberta em outra aba do navegador.
    window.addEventListener('storage', sync);

    return () => {
      window.removeEventListener(CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const change = useCallback((patch: Partial<CardSettings>) => {
    setSettings(saveCardSettings(patch));
  }, []);

  return {
    ...settings,
    setAnswerMode: (answerMode) => change({ answerMode }),
    setTargetRetention: (targetRetention) => change({ targetRetention }),
    setNewPerDay: (newPerDay) => change({ newPerDay }),
  };
}
