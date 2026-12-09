import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { Switch } from '../../ui/Switch.tsx';
import { TextArea } from '../../ui/TextArea.tsx';
import { DeckChips } from './DeckChips.tsx';
import { CloseIcon, PlusIcon } from '../../ui/icons.tsx';
import { checkCard, MAX_CARD_LENGTH } from '../../domain/cards/text.ts';
import type { CardField } from '../../domain/cards/text.ts';
import {
  checkChoiceCard,
  MAX_CHOICE_LENGTH,
  MAX_CHOICES,
  MIN_CHOICES,
} from '../../domain/cards/choice.ts';
import type { ChoiceField } from '../../domain/cards/choice.ts';
import type { CardChoice, CardKind, Deck } from '../../domain/types.ts';
import styles from './CardFormSheet.module.css';

export interface CardFormValues {
  deckId: string;
  front: string;
  back: string;
  kind: CardKind;
  choices: CardChoice[];
  correctChoiceId: string | null;
  shuffleChoices: boolean;
  explanation: string;
  /** Criar tambem o cartao invertido. Nunca vem true ao editar. */
  withReverse: boolean;
}

interface CardFormSheetProps {
  title: string;
  submitLabel: string;
  decks: readonly Deck[];
  initial?: Partial<CardFormValues>;
  /** Baralho ja escolhido quando o formulario abre sem cartao nenhum. */
  defaultDeckId?: string | null;
  /** Em "Editar" a chave de criar o inverso nao faz sentido e nao aparece. */
  allowReverse?: boolean;
  onClose: () => void;
  onSubmit: (values: CardFormValues) => void | Promise<void>;
}

/** Os campos da multipla escolha a partir de um cartao que ja existe. */
function initialTexts(initial?: Partial<CardFormValues>): string[] {
  const texts = (initial?.choices ?? []).map((choice) => choice.text);

  // Dois campos vazios de saida: e o minimo de alternativas, e abrir o
  // formulario ja com onde escrever poupa um toque.
  while (texts.length < MIN_CHOICES) texts.push('');

  return texts;
}

function initialCorrect(initial?: Partial<CardFormValues>): number | null {
  const index = (initial?.choices ?? []).findIndex(
    (choice) => choice.id === initial?.correctChoiceId,
  );

  return index === -1 ? null : index;
}

/** Painel de criar / editar cartao: frente e verso, ou multipla escolha. */
export function CardFormSheet({
  title,
  submitLabel,
  decks,
  initial,
  defaultDeckId,
  allowReverse = false,
  onClose,
  onSubmit,
}: CardFormSheetProps) {
  const [kind, setKind] = useState<CardKind>(initial?.kind ?? 'basic');
  const [deckId, setDeckId] = useState<string | null>(initial?.deckId ?? defaultDeckId ?? null);
  const [withReverse, setWithReverse] = useState(false);
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [texts, setTexts] = useState<string[]>(() => initialTexts(initial));
  const [correctIndex, setCorrectIndex] = useState<number | null>(() => initialCorrect(initial));
  const [shuffle, setShuffle] = useState(initial?.shuffleChoices ?? true);
  const [explanation, setExplanation] = useState(initial?.explanation ?? '');
  /** Vira true quando a pessoa tenta salvar algo incompleto. */
  const [revealed, setRevealed] = useState(false);

  const basicCheck = checkCard({ front, back });
  /** Sem baralho escolhido nao da para gravar: o cartao tem que morar em um. */
  const deckError = revealed && deckId === null ? 'Escolha um baralho.' : null;
  const choiceCheck = checkChoiceCard({ front, texts, correctIndex, explanation });

  /*
   * Campo vazio so reclama depois de uma tentativa de salvar: cobrar o verso
   * de quem ainda esta escrevendo a frente seria grosseiro.
   */
  function basicError(field: CardField): string | null {
    if (!revealed || basicCheck.status !== 'error' || basicCheck.field !== field) return null;

    return basicCheck.message;
  }

  function choiceError(field: ChoiceField): string | null {
    if (!revealed || choiceCheck.status !== 'error' || choiceCheck.field !== field) return null;

    return choiceCheck.message;
  }

  function changeText(index: number, value: string) {
    setTexts((current) => current.map((text, i) => (i === index ? value : text)));
  }

  function removeText(index: number) {
    setTexts((current) => current.filter((_, i) => i !== index));

    // A marca de "correta" acompanha o buraco que a remocao deixou.
    setCorrectIndex((current) => {
      if (current === null || current === index) return null;
      return current > index ? current - 1 : current;
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (deckId === null) {
      setRevealed(true);
      return;
    }

    if (kind === 'basic') {
      if (basicCheck.status !== 'ok') {
        setRevealed(true);
        return;
      }

      void onSubmit({
        deckId,
        front: basicCheck.front,
        back: basicCheck.back,
        kind: 'basic',
        choices: [],
        correctChoiceId: null,
        shuffleChoices: true,
        explanation: '',
        withReverse: allowReverse && withReverse,
      });
      return;
    }

    if (choiceCheck.status !== 'ok') {
      setRevealed(true);
      return;
    }

    void onSubmit({
      deckId,
      front: choiceCheck.front,
      back: choiceCheck.back,
      kind: 'choice',
      choices: choiceCheck.choices,
      correctChoiceId: choiceCheck.correctChoiceId,
      shuffleChoices: shuffle,
      explanation: choiceCheck.explanation,
      // Inverter uma multipla escolha nao quer dizer nada.
      withReverse: false,
    });
  }

  const choiceListError = choiceError('choices') ?? choiceError('correct');

  return (
    <Sheet title={title} onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <Segmented
          label="Tipo de cartão"
          block
          value={kind}
          onChange={setKind}
          options={[
            { value: 'basic', label: 'Frente e verso' },
            { value: 'choice', label: 'Múltipla escolha' },
          ]}
        />

        <TextArea
          label={kind === 'basic' ? 'Frente' : 'Pergunta'}
          placeholder="O que é um ponteiro?"
          value={front}
          rows={3}
          maxLength={MAX_CARD_LENGTH}
          autoComplete="off"
          error={kind === 'basic' ? basicError('front') : choiceError('front')}
          onChange={(event) => setFront(event.target.value)}
        />

        {kind === 'basic' ? (
          <TextArea
            label="Verso"
            placeholder="Uma variável que guarda um endereço de memória"
            value={back}
            rows={4}
            maxLength={MAX_CARD_LENGTH}
            autoComplete="off"
            hint="Trecho entre crases vira código: `malloc`."
            error={basicError('back')}
            onChange={(event) => setBack(event.target.value)}
          />
        ) : (
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>Alternativas</legend>
            <p className={styles.legendHint}>Marque o círculo da alternativa correta.</p>

            <ul className={styles.choiceList}>
              {texts.map((text, index) => (
                // A posicao e a identidade aqui: as alternativas nao tem id
                // antes de serem salvas, e remover uma renumera as de baixo.
                <li key={index} className={styles.choice}>
                  <input
                    type="radio"
                    className={styles.radio}
                    name="correct-choice"
                    checked={correctIndex === index}
                    aria-label={`Alternativa ${index + 1} é a correta`}
                    onChange={() => setCorrectIndex(index)}
                  />
                  <input
                    type="text"
                    className={styles.choiceInput}
                    value={text}
                    placeholder={`Alternativa ${index + 1}`}
                    maxLength={MAX_CHOICE_LENGTH}
                    autoComplete="off"
                    aria-label={`Alternativa ${index + 1}`}
                    onChange={(event) => changeText(index, event.target.value)}
                  />
                  {texts.length > MIN_CHOICES ? (
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={`Remover a alternativa ${index + 1}`}
                      onClick={() => removeText(index)}
                    >
                      <CloseIcon />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>

            {texts.length < MAX_CHOICES ? (
              <Button
                variant="ghost"
                icon={<PlusIcon />}
                onClick={() => setTexts((current) => [...current, ''])}
              >
                Adicionar alternativa
              </Button>
            ) : null}

            {choiceListError ? <p className={styles.error}>{choiceListError}</p> : null}
          </fieldset>
        )}

        {kind === 'choice' ? (
          <>
            <TextArea
              label="Explicação (opcional)"
              placeholder="Aparece depois da resposta."
              value={explanation}
              rows={2}
              maxLength={MAX_CARD_LENGTH}
              autoComplete="off"
              error={choiceError('explanation')}
              onChange={(event) => setExplanation(event.target.value)}
            />

            <Switch
              label="Embaralhar alternativas"
              description='Desligue em questões do tipo "todas as anteriores".'
              checked={shuffle}
              onChange={setShuffle}
            />
          </>
        ) : null}

        {kind === 'basic' && allowReverse ? (
          <Switch
            label="Criar também o inverso"
            description="Dois cartões ligados: um pergunta a frente, o outro o verso. Cada um com o seu próprio agendamento."
            checked={withReverse}
            onChange={setWithReverse}
          />
        ) : null}

        <DeckChips decks={decks} selectedId={deckId} onSelect={setDeckId} />
        {deckError ? <p className={styles.error}>{deckError}</p> : null}

        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit">
            {submitLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
