import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../ui/Button.tsx';
import { EmptyState } from '../../ui/EmptyState.tsx';
import { IconButton } from '../../ui/IconButton.tsx';
import { Snackbar } from '../../ui/Snackbar.tsx';
import {
  CardsIcon,
  CheckIcon,
  CloseIcon,
  FlipIcon,
  HelpIcon,
  MoreIcon,
  SkipIcon,
  SpeakerIcon,
} from '../../ui/icons.tsx';
import {
  answerCard as saveAnswer,
  buildQueue,
  postponeCard,
  suspendCard,
  updateCard,
} from '../../db/cards.ts';
import { useDecks } from '../../db/hooks.ts';
import {
  answerCard as answerInSession,
  currentCardId,
  dropCard,
  isSessionDone,
  revealAnswer,
  skipCard,
  startSession,
} from '../../domain/cards/session.ts';
import type { ReviewSession } from '../../domain/cards/session.ts';
import { forecastCard, formatIntervalDays } from '../../domain/cards/scheduler.ts';
import { MINUTE_MS } from '../../domain/time.ts';
import { useNow } from '../../app/useNow.ts';
import { answerRatings, ratingHint, ratingLabel } from '../../domain/cards/settings.ts';
import { choiceRatings, isChoiceCorrect, presentChoices } from '../../domain/cards/choice.ts';
import type { Card, CardRating } from '../../domain/types.ts';
import { CardText } from './CardText.tsx';
import { CardFormSheet } from './CardFormSheet.tsx';
import { CardMenuSheet } from './CardMenuSheet.tsx';
import { ChoiceOptions } from './ChoiceOptions.tsx';
import { RatingHelpSheet } from './RatingHelpSheet.tsx';
import {
  hasSeenRatingHelp,
  loadCardSettings,
  markRatingHelpSeen,
  useCardSettings,
} from './settings.ts';
import { useCardShortcuts } from './useCardShortcuts.ts';
import { canSpeak, primeVoices, speak, stopSpeaking } from './speech.ts';
import styles from './ReviewSessionPage.module.css';

/** Quantas colunas os botoes de nota ocupam. */
function columnsFor(count: number): string {
  if (count === 4) return styles.buttonsFour ?? '';
  if (count === 3) return styles.buttonsThree ?? '';
  if (count === 1) return styles.buttonsOne ?? '';

  return '';
}

/** Arrasto, em pixels, que conta como "pular". */
const SWIPE_DISTANCE = 70;

/** Desvio vertical que denuncia uma rolagem, e nao um arrasto de lado. */
const SWIPE_SLOPE = 50;

/**
 * A sessao de revisao: um cartao por vez, toque para virar, e os botoes de
 * resposta com a data que cada um vai marcar.
 *
 * A fila e montada **uma vez**, ao abrir a tela, e nao por `useLiveQuery`: se
 * ela se refizesse a cada gravacao, responder um cartao mudaria a fila debaixo
 * dos pes de quem esta estudando. Quem manda na ordem daqui para frente e a
 * maquina de estados de `domain/cards/session.ts` - inclusive o "errei", que
 * devolve o cartao para o fim, e o "pular", que faz o mesmo sem nota nenhuma.
 *
 * O gesto de arrastar so pula. Avaliar por gesto seria dar nota errada por
 * engano, e nota errada no FSRS custa semanas de agendamento.
 */
export function ReviewSessionPage() {
  const navigate = useNavigate();
  const settings = useCardSettings();
  /*
   * O relogio da previa dos botoes.
   *
   * Minuto a minuto: os intervalos do FSRS sao contados em dias, entao o
   * numero embaixo do botao so mudaria na virada da meia-noite - e ai e certo
   * que ele mude. O que nao pode acontecer e "3 dias" virar "4 dias" a cada
   * redesenho da tela, e por isso o instante nao e lido na hora de desenhar.
   */
  const now = useNow(true, MINUTE_MS);
  const decks = useDecks();
  /** Qual baralho revisar. Sem o parametro na rota, sao todos. */
  const { deckId } = useParams<{ deckId: string }>();

  /** Os cartoes da sessao, atualizados a cada resposta. */
  const [cards, setCards] = useState<Map<string, Card> | null>(null);
  const [session, setSession] = useState<ReviewSession | null>(null);
  /** Trava os botoes enquanto a resposta esta sendo gravada. */
  const [saving, setSaving] = useState(false);
  /** A alternativa tocada no cartao de multipla escolha. */
  const [chosen, setChosen] = useState<string | null>(null);
  /*
   * A explicacao dos quatro botoes aparece sozinha uma unica vez, na primeira
   * sessao em que eles sao usados: quem acabou de ligar o modo de quatro ainda
   * nao sabe que "Difícil" conta como acerto, e descobrir isso errando e caro.
   * A conta e feita na montagem da tela, e nao num efeito, para a ajuda ja
   * nascer aberta em vez de aparecer um instante depois.
   */
  const [helping, setHelping] = useState(() => {
    if (loadCardSettings().answerMode !== 'four' || hasSeenRatingHelp()) return false;

    markRatingHelpSeen();
    return true;
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState<Card | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      // O limite diario e lido aqui, e nao observado: a fila desta sessao e a
      // que existia quando ela comecou.
      const queue = await buildQueue(
        deckId === undefined ? { now: Date.now() } : { now: Date.now(), deckIds: [deckId] },
      );
      if (cancelled) return;

      setCards(new Map(queue.cards.map((card) => [card.id, card])));
      setSession(startSession(queue.cards.map((card) => card.id)));
    })();

    return () => {
      cancelled = true;
    };
  }, [deckId]);

  /*
   * As vozes sao pedidas na montagem e a fala e cortada ao sair: sem o
   * `cancel`, fechar a sessao no meio de uma frase deixa o aparelho falando
   * sozinho em outra tela.
   */
  useEffect(() => {
    primeVoices();
    return stopSpeaking;
  }, []);

  const id = session === null ? null : currentCardId(session);
  const card = id === null ? undefined : cards?.get(id);
  const deck = card === undefined ? undefined : decks?.find((item) => item.id === card.deckId);
  /**
   * O botao de ouvir so existe quando o baralho tem idioma **e** o navegador
   * sabe falar. `voices` nao e usado para nada a nao ser redesenhar quando a
   * lista de vozes chega: no iPhone ela vem vazia e so aparece depois.
   */
  const language = deck?.language ?? null;
  const speaking = language !== null && canSpeak();

  /** O botao de ouvir, ou nada quando o baralho nao tem idioma. */
  function listen(text: string) {
    if (!speaking || language === null) return null;

    return (
      <button
        type="button"
        className={styles.listen}
        aria-label="Ouvir em voz alta"
        onClick={() => speak(text, language)}
      >
        <SpeakerIcon />
        Ouvir
      </button>
    );
  }

  const revealed = session?.revealed ?? false;
  const isChoice = card?.kind === 'choice' && card.choices.length > 0;
  const gotItRight = card ? isChoiceCorrect(card, chosen) : false;

  const forecast =
    card && revealed
      ? forecastCard({
          id: card.id,
          state: card,
          now,
          targetRetention: settings.targetRetention,
        })
      : [];

  /*
   * As notas oferecidas agora.
   *
   * No cartao comum sao as do modo escolhido. No de multipla escolha, quem
   * errou nao gradua nada (o erro ja e "de novo") e quem acertou escolhe entre
   * as notas de acerto.
   */
  const ratings: CardRating[] = !isChoice
    ? answerRatings(settings.answerMode)
    : gotItRight
      ? choiceRatings(settings.answerMode)
      : [1];

  function reveal() {
    if (isChoice) return;

    setSession((current) => (current ? revealAnswer(current) : current));
  }

  function choose(choiceId: string) {
    if (chosen !== null || saving) return;

    setChosen(choiceId);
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
        setChosen(null);
      } finally {
        setSaving(false);
      }
    })();
  }

  function leaveSession() {
    void navigate('/revisar');
  }

  function skip() {
    if (saving || !card) return;

    setSession((current) => (current ? skipCard(current) : current));
    setChosen(null);
  }

  function leave(cardId: string) {
    setSession((current) => (current ? dropCard(current, cardId) : current));
    setChosen(null);
    setMenuOpen(false);
  }

  function postpone() {
    if (!card) return;

    void postponeCard(card.id);
    leave(card.id);
    setNotice('Adiado. Volta amanhã.');
  }

  function suspend() {
    if (!card) return;

    void suspendCard(card.id);
    leave(card.id);
    setNotice('Suspenso. Reative na lista de cartões.');
  }

  /*
   * Antes de escolher, os numeros apontam as alternativas; depois, as notas.
   * Sao os dois unicos significados que um numero tem nesta tela.
   */
  function pressDigit(digit: number) {
    if (!card) return;

    if (isChoice && !revealed) {
      const shown = presentChoices(card, `${card.id}:${card.reps}`);
      const picked = shown[digit - 1];
      if (picked) choose(picked.id);
      return;
    }

    if (!revealed) return;

    const rating = ratings.find((value) => value === digit);
    if (rating !== undefined) answer(rating);
  }

  useCardShortcuts({
    enabled: !helping && !menuOpen && editing === null && card !== undefined,
    onReveal: reveal,
    onDigit: pressDigit,
    onSkip: skip,
    onEdit: () => setEditing(card ?? null),
  });

  /** Onde o dedo encostou, para medir o arrasto. */
  const touch = useRef<{ x: number; y: number } | null>(null);

  function onTouchStart(event: React.TouchEvent) {
    const point = event.touches[0];
    touch.current = point ? { x: point.clientX, y: point.clientY } : null;
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = touch.current;
    const point = event.changedTouches[0];
    touch.current = null;

    if (!start || !point) return;

    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;

    // So para a esquerda, e so quando o dedo andou mais de lado que para cima
    // ou para baixo: senao rolar a tela pularia cartao sem querer.
    if (dx > -SWIPE_DISTANCE || Math.abs(dy) >= SWIPE_SLOPE) return;

    // Sem isto, o navegador ainda manda o clique no fim do arrasto - e o
    // clique cairia no cartao seguinte, virando ele antes da hora.
    if (event.cancelable) event.preventDefault();
    skip();
  }

  const sheets = (
    <>
      {helping ? <RatingHelpSheet onClose={() => setHelping(false)} /> : null}
      {menuOpen && card ? (
        <CardMenuSheet
          front={card.front}
          onClose={() => setMenuOpen(false)}
          onPostpone={postpone}
          onSuspend={suspend}
          onEdit={() => {
            setMenuOpen(false);
            setEditing(card);
          }}
        />
      ) : null}
      {editing ? (
        <CardFormSheet
          title="Editar cartão"
          submitLabel="Salvar"
          decks={decks ?? []}
          initial={editing}
          onClose={() => setEditing(null)}
          onSubmit={async (values) => {
            await updateCard(editing.id, values);

            // A sessao continua com o cartao que ela ja tinha: so o texto
            // mudou, e o estado do FSRS e o mesmo de antes da correcao.
            setCards((current) => {
              const next = new Map(current);
              const previous = next.get(editing.id);
              if (previous) next.set(editing.id, { ...previous, ...values });
              return next;
            });
            setEditing(null);
          }}
        />
      ) : null}
      {notice ? <Snackbar message={notice} onDismiss={() => setNotice(null)} /> : null}
    </>
  );

  if (cards === null || session === null) {
    return <div className={styles.screen} />;
  }

  // Fila vazia desde o comeco: nada vencia quando a tela abriu.
  if (session.answers === 0 && session.skipped === 0 && isSessionDone(session)) {
    return (
      <Shell label="Revisão" onLeave={leaveSession} sheets={sheets}>
        <div className={styles.center}>
          <EmptyState
            icon={<CardsIcon />}
            title="Nada para revisar agora"
            description="Todos os cartões de hoje já foram respondidos."
            action={
              <Button variant="primary" onClick={leaveSession}>
                Voltar
              </Button>
            }
          />
        </div>
      </Shell>
    );
  }

  if (isSessionDone(session)) {
    return (
      <Shell label="Revisão concluída" onLeave={leaveSession} sheets={sheets}>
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
            <Button variant="primary" block onClick={leaveSession}>
              Concluir
            </Button>
          </div>
        </div>
      </Shell>
    );
  }

  // Cartao que saiu do banco no meio da sessao (excluido em outra tela).
  if (!card) {
    return (
      <Shell label="Revisão" onLeave={leaveSession} sheets={sheets}>
        <div className={styles.center}>
          <EmptyState
            title="Esse cartão não está mais aqui"
            description="Ele foi excluído."
            action={
              <Button variant="primary" onClick={leaveSession}>
                Voltar
              </Button>
            }
          />
        </div>
      </Shell>
    );
  }

  const remaining = session.queue.length;
  const label = `${remaining} ${remaining === 1 ? 'cartão na fila' : 'cartões na fila'}${
    session.reviewed > 0 ? ` · ${session.reviewed} feitos` : ''
  }`;

  const tools = (
    <>
      {settings.answerMode === 'four' ? (
        <IconButton
          label="O que significa cada botão"
          icon={<HelpIcon />}
          onClick={() => setHelping(true)}
        />
      ) : null}
      <IconButton label="Opções do cartão" icon={<MoreIcon />} onClick={() => setMenuOpen(true)} />
    </>
  );

  return (
    <Shell label={label} onLeave={leaveSession} sheets={sheets} tools={tools}>
      <div className={styles.stage} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {isChoice ? (
          <div className={styles.card}>
            <div className={styles.front}>
              <CardText text={card.front} size="big" />
            </div>
            {listen(card.front)}
            <ChoiceOptions card={card} chosen={chosen} onChoose={choose} />
            {chosen !== null && card.explanation !== '' ? (
              <p className={styles.explanation}>
                <CardText text={card.explanation} />
              </p>
            ) : null}
          </div>
        ) : revealed ? (
          <div className={styles.card}>
            <div className={styles.front}>
              <CardText text={card.front} size="big" />
            </div>
            {listen(card.front)}
            <hr className={styles.divider} />
            <div className={styles.back}>
              <CardText text={card.back} size="big" />
            </div>
            {listen(card.back)}
          </div>
        ) : (
          <div className={styles.card}>
            {/*
              O cartao fechado e um botao, mas o de ouvir nao pode ficar dentro
              dele: um botao dentro de outro nao e HTML valido, e tocar no alto-
              falante viraria o cartao sem querer.
            */}
            <button type="button" className={styles.tapArea} onClick={reveal}>
              <div className={styles.front}>
                <CardText text={card.front} size="big" />
              </div>
              <span className={styles.flipHint}>
                <FlipIcon />
                Toque para ver o verso
              </span>
            </button>
            {listen(card.front)}
          </div>
        )}
      </div>

      <footer className={styles.answers}>
        {revealed ? (
          <div
            className={`${styles.buttons} ${columnsFor(ratings.length)}`}
            role="group"
            aria-label="Como foi a resposta"
          >
            {ratings.map((rating) => {
              const item = forecast.find((entry) => entry.rating === rating);
              const interval = item ? formatIntervalDays(item.intervalDays) : '';
              const isAgain = rating === 1;

              return (
                <button
                  key={rating}
                  type="button"
                  className={`${styles.answer} ${isAgain ? styles.answerAgain : ''}`}
                  disabled={saving}
                  onClick={() => answer(rating)}
                >
                  <span className={styles.answerLabel}>
                    {isChoice && isAgain ? 'Continuar' : ratingLabel(rating, settings.answerMode)}
                  </span>
                  <span className={styles.answerHint}>
                    {/* Nota 1 devolve o cartao para o fim da fila de agora;
                        a data que o FSRS marcou vale depois desta sessao.
                        A legenda do modo de quatro ("Lembrei com esforço") so
                        aparece no cartao comum: na multipla escolha os tres
                        botoes dividem a largura e so cabe o intervalo. */}
                    {isAgain
                      ? 'volta nesta sessão'
                      : !interval
                        ? ''
                        : settings.answerMode === 'four' && !isChoice
                          ? `${ratingHint(rating)} · ${interval}`
                          : interval}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className={styles.beforeAnswer}>
            {isChoice ? (
              <p className={styles.chooseHint}>Escolha uma alternativa.</p>
            ) : (
              <Button variant="primary" block onClick={reveal}>
                Ver o verso
              </Button>
            )}
          </div>
        )}

        <button type="button" className={styles.skip} disabled={saving} onClick={skip}>
          <SkipIcon />
          Pular
        </button>
      </footer>
    </Shell>
  );
}

interface ShellProps {
  label: string;
  onLeave: () => void;
  sheets: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
}

/** A moldura da sessao: a linha de cima, o conteudo e os paineis abertos. */
function Shell({ label, onLeave, sheets, tools, children }: ShellProps) {
  return (
    <div className={styles.screen}>
      <header className={styles.bar}>
        <span className={styles.progress}>{label}</span>
        <div className={styles.tools}>
          {tools}
          <IconButton label="Sair da revisão" icon={<CloseIcon />} onClick={onLeave} />
        </div>
      </header>
      {children}
      {sheets}
    </div>
  );
}
