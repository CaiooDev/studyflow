import { useState } from 'react';
import { Card } from '../../ui/Card.tsx';
import { Segmented } from '../../ui/Segmented.tsx';
import { TextField } from '../../ui/TextField.tsx';
import {
  CARD_RETENTION_STEPS,
  formatCardRetention,
  parseNewPerDay,
  validateNewPerDay,
} from '../../domain/cards/settings.ts';
import type { AnswerMode } from '../../domain/cards/settings.ts';
import { useCardSettings } from './settings.ts';
import styles from './CardSettingsCard.module.css';

const MODE_OPTIONS: { value: AnswerMode; label: string }[] = [
  { value: 'two', label: '2 botões' },
  { value: 'four', label: '4 botões' },
];

const RETENTION_OPTIONS = CARD_RETENTION_STEPS.map((value) => ({
  value: String(value),
  label: formatCardRetention(value),
}));

/** Bloco de Ajustes com as preferencias dos cartoes. */
export function CardSettingsCard() {
  const settings = useCardSettings();

  /** O campo do limite e texto enquanto esta sendo digitado. */
  const [newPerDay, setNewPerDay] = useState(() => String(settings.newPerDay));

  const error = validateNewPerDay(newPerDay);

  function handleNewPerDay(value: string) {
    setNewPerDay(value);

    // Grava assim que o numero serve: nao existe botao de salvar aqui.
    const parsed = parseNewPerDay(value);
    if (parsed !== null) settings.setNewPerDay(parsed);
  }

  return (
    <Card title="Cartões">
      <Segmented
        label="Botões de resposta"
        block
        value={settings.answerMode}
        onChange={settings.setAnswerMode}
        options={MODE_OPTIONS}
      />
      <p className={styles.text}>
        {settings.answerMode === 'two'
          ? '"Errei" e "Lembrei". O mais simples: a pergunta é só se você lembrou.'
          : '"De novo", "Difícil", "Bom" e "Fácil". Diz ao app o quanto custou lembrar.'}
      </p>

      <Segmented
        label="Retenção-alvo"
        block
        value={String(settings.targetRetention)}
        onChange={(value) => settings.setTargetRetention(Number(value))}
        options={RETENTION_OPTIONS}
      />
      <p className={styles.text}>
        A chance de lembrar que o app persegue ao marcar a próxima revisão. Pedir{' '}
        {formatCardRetention(CARD_RETENTION_STEPS[CARD_RETENTION_STEPS.length - 1] ?? 0.95)}{' '}
        aproxima os cartões e dá mais trabalho por dia; pedir{' '}
        {formatCardRetention(CARD_RETENTION_STEPS[0] ?? 0.75)} afasta, e você esquece mais. 90% é o
        equilíbrio recomendado.
      </p>

      <TextField
        label="Cartões novos por dia (padrão)"
        type="number"
        inputMode="numeric"
        min={0}
        max={200}
        value={newPerDay}
        error={error}
        hint="É com este número que um baralho novo nasce. Cada baralho tem o seu, e você muda na tela dele."
        onChange={(event) => handleNewPerDay(event.target.value)}
      />
      <p className={styles.text}>
        Os cartões vencidos aparecem todos, sem limite. O limite vale só para os novos, e é por
        baralho — em “Revisar tudo” os limites se somam.
      </p>
    </Card>
  );
}
