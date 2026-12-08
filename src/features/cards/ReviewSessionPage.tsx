import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { CardsIcon, CheckIcon, CloseIcon, FlipIcon } from '../../ui/icons.tsx';
import { answerCard as saveAnswer, buildQueue } from '../../db/cards.ts';
import {
  answerCard as answerInSession,
  currentCardId,
  isSessionDone,
  revealAnswer,
  startSession,
} from '../../domain/cards/session.ts';
import type { ReviewSession } from '../../domain/cards/session.ts';
import { forecastCard, formatIntervalDays } from '../../domain/cards/scheduler.ts';
import { answerRatings, ratingLabel } from '../../domain/cards/settings.ts';
import type { Card, CardRating } from '../../domain/types.ts';
import { CardText } from './CardText.tsx';
import { loadCardSettings, useCardSettings } from './settings.ts';
import styles from './ReviewSessionPage.module.css';

/**
 * A sessao de revisao: um cartao por vez, toque para virar, e os botoes de
 * resposta com a data que cada um vai marcar.
 *
 * A fila e montada **uma vez**, ao abrir a tela, e nao por `useLiveQuery`: se
 * ela se refizesse a cada gravacao, responder um cartao mudaria a fila debaixo
 * dos pes de quem esta estudando. Quem manda na ordem daqui para frente e a
 * maquina de estados de `domain/cards/session.ts` - inclusive o "errei", que
 * devolve o cartao para o fim.
 */
export function ReviewSessionPage() {
  const navigate = useNavigate();
  const settings = useCardSettings();

  /** Os cartoes da sessao, atualizados a cada resposta. */
  const [cards, setCards] = useState<Map<string, Card> | null>(null);
  const [session, setSession] = useState<ReviewSession | null>(null);
  /** Instante em que o verso apareceu: e com ele que a previa dos botoes sai. */
  const [revealedAt, setRevealedAt] = useState(() => Date.now());
  /** Trava os botoes enquanto a resposta esta sendo gravada. */
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      // O limite diario e lido aqui, e nao observado: a fila desta sessao e a
      // que existia quando ela comecou.
      const queue = await buildQueue({ now: Date.now(), newPerDay: loadCardSettings().newPerDay });
      if (cancelled) return;

      setCards(new Map(queue.cards.map((card) => [card.id, card])));
      setSession(startSession(queue.cards.map((card) => card.id)));
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const close = (
    <IconButton
      label="Sair da revisão"
      icon={<CloseIcon />}
      onClick={() => void navigate('/revisar')}
    />
  );

  if (cards === null || session === null) {
    return <div className={styles.screen} />;
  }

  // Fila vazia desde o comeco: nada vencia quando a tela abriu.
  if (session.answers === 0 && isSessionDone(session)) {
    return (
      <div className={styles.screen}>
        <header className={styles.bar}>
          <span className={styles.progress}>Revisão</span>
          {close}
        </header>
        <div className={styles.center}>
          <EmptyState
            icon={<CardsIcon />}
            title="Nada para revisar agora"
            description="Todos os cartões de hoje já foram respondidos."
            action={
              <Button variant="primary" onClick={() => void navigate('/revisar')}>
                Voltar
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  if (isSessionDone(session)) {
    return (
      <div className={styles.screen}>
        <header className={styles.bar}>
          <span className={styles.progress}>Revisão concluída</span>
          {close}
        </header>

        <div className={styles.center}>
          <div className={styles.done}>
            <span className={styles.doneMark} aria-hidden="true">
              <CheckIcon />
            </span>
            <strong className={styles.doneTitle}>
              {session.reviewed} {session.reviewed === 1 ? 'cartão revisado' : 'cartões revisados'}
            </strong>
            <span className={styles.doneHint}>
              {session.recalled} {session.recalled === 1 ? 'lembrado' : 'lembrados'}
              {session.lapsed.length > 0
                ? ` · ${session.lapsed.length} ${session.lapsed.length === 1 ? 'errou' : 'erraram'} no caminho`
                : ''}
            </span>
            <Button variant="primary" block onClick={() => void navigate('/revisar')}>
              Concluir
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const id = currentCardId(session);
  const card = id === null ? undefined : cards.get(id);

  // Cartao que saiu do banco no meio da sessao (excluido em outra tela).
  if (!card) {
    return (
      <div className={styles.screen}>
        <header className={styles.bar}>
          <span className={styles.progress}>Revisão</span>
          {close}
        </header>
        <div className={styles.center}>
          <EmptyState
            title="Esse cartão não está mais aqui"
            description="Ele foi excluído."
            action={
              <Button variant="primary" onClick={() => void navigate('/revisar')}>
                Voltar
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const ratings = answerRatings(settings.answerMode);
  const forecast = session.revealed
    ? forecastCard({
        id: card.id,
        state: card,
        now: revealedAt,
        targetRetention: settings.targetRetention,
      })
    : [];

  function reveal() {
    setRevealedAt(Date.now());
    setSession((current) => (current ? revealAnswer(current) : current));
  }

  function answer(rating: CardRating) {
    if (saving || !card) return;
    setSaving(true);

    void (async () => {
      try {
        const updated = await saveAnswer({
          card,
          rating,
          targetRetention: settings.targetRetention,
        });

        setCards((current) => {
          const next = new Map(current);
          next.set(updated.id, updated);
          return next;
        });
        setSession((current) => (current ? answerInSession(current, rating) : current));
      } finally {
        setSaving(false);
      }
    })();
  }

  const remaining = session.queue.length;

  return (
    <div className={styles.screen}>
      <header className={styles.bar}>
        <span className={styles.progress}>
          {remaining} {remaining === 1 ? 'cartão na fila' : 'cartões na fila'}
          {session.reviewed > 0 ? ` · ${session.reviewed} feitos` : ''}
        </span>
        {close}
      </header>

      <div className={styles.stage}>
        {session.revealed ? (
          <div className={styles.card}>
            <div className={styles.front}>
              <CardText text={card.front} size="big" />
            </div>
            <hr className={styles.divider} />
            <div className={styles.back}>
              <CardText text={card.back} size="big" />
            </div>
          </div>
        ) : (
          <button type="button" className={`${styles.card} ${styles.tappable}`} onClick={reveal}>
            <div className={styles.front}>
              <CardText text={card.front} size="big" />
            </div>
            <span className={styles.flipHint}>
              <FlipIcon />
              Toque para ver o verso
            </span>
          </button>
        )}
      </div>

      <footer className={styles.answers}>
        {session.revealed ? (
          <div
            className={`${styles.buttons} ${ratings.length > 2 ? styles.buttonsFour : ''}`}
            role="group"
            aria-label="Como foi a resposta"
          >
            {ratings.map((rating) => {
              const item = forecast.find((entry) => entry.rating === rating);

              return (
                <button
                  key={rating}
                  type="button"
                  className={`${styles.answer} ${rating === 1 ? styles.answerAgain : ''}`}
                  disabled={saving}
                  onClick={() => answer(rating)}
                >
                  <span className={styles.answerLabel}>
                    {ratingLabel(rating, settings.answerMode)}
                  </span>
                  <span className={styles.answerHint}>
                    {/* Nota 1 devolve o cartao para o fim da fila de agora;
                        a data que o FSRS marcou vale depois desta sessao. */}
                    {rating === 1
                      ? 'volta nesta sessão'
                      : item
                        ? formatIntervalDays(item.intervalDays)
                        : ''}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <Button variant="primary" block onClick={reveal}>
            Ver o verso
          </Button>
        )}
      </footer>
    </div>
  );
}
