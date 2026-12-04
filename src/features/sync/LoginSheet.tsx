import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { SyncError } from './client.ts';
import {
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validatePassword,
  validatePasswordAgain,
} from './credentials.ts';
import type { LoginResult } from './useSync.ts';
import styles from './SyncCard.module.css';

interface LoginSheetProps {
  enter: (email: string, password: string) => Promise<LoginResult>;
  register: (email: string, password: string) => Promise<LoginResult>;
  onEntered: (result: LoginResult) => void;
  onClose: () => void;
}

/** Entrar numa conta que existe, ou criar uma. */
type Mode = 'in' | 'up';

function describe(error: unknown): string {
  if (error instanceof SyncError) return error.message;
  return 'Não foi possível agora. Tente de novo em instantes.';
}

/**
 * Login por e-mail e senha.
 *
 * E senha, e nao link nem codigo no e-mail, por um motivo pratico: o plano
 * gratuito do Supabase nao deixa editar o modelo de e-mail sem um servidor de
 * e-mail proprio, e o link padrao abre no Safari, fora do app instalado - a
 * sessao ficaria no lugar errado. Com senha, nada depende de e-mail chegando.
 */
export function LoginSheet({ enter, register, onEntered, onClose }: LoginSheetProps) {
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);

  /** Erro por campo; o da senha tambem recebe a recusa do servidor. */
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [againError, setAgainError] = useState<string | null>(null);

  const creating = mode === 'up';

  function clearErrors() {
    setEmailError(null);
    setPasswordError(null);
    setAgainError(null);
  }

  function switchMode(next: Mode) {
    setMode(next);
    setAgain('');
    clearErrors();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const emailProblem = validateEmail(email);
    const passwordProblem = validatePassword(password);
    const againProblem = creating ? validatePasswordAgain(password, again) : null;

    setEmailError(emailProblem);
    setPasswordError(passwordProblem);
    setAgainError(againProblem);

    if (emailProblem || passwordProblem || againProblem) return;

    setBusy(true);

    void (async () => {
      try {
        onEntered(await (creating ? register(email, password) : enter(email, password)));
      } catch (problem) {
        setPasswordError(describe(problem));
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <Sheet title={creating ? 'Criar conta' : 'Entrar para sincronizar'} onClose={onClose}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <p className={styles.text}>
          {creating
            ? 'A conta serve para ter as mesmas matérias, aulas e sessões em todos os seus aparelhos. Guarde a senha: ela é a única forma de entrar.'
            : 'Entre com a conta que você já criou. O app continua funcionando offline: a nuvem é só uma cópia.'}
        </p>

        <TextField
          label="Seu e-mail"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="voce@exemplo.com"
          value={email}
          error={emailError}
          onChange={(event) => {
            setEmail(event.target.value);
            clearErrors();
          }}
        />

        <TextField
          label="Senha"
          type={reveal ? 'text' : 'password'}
          autoComplete={creating ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          spellCheck={false}
          value={password}
          error={passwordError}
          hint={creating ? `Pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` : undefined}
          onChange={(event) => {
            setPassword(event.target.value);
            clearErrors();
          }}
        />

        {creating ? (
          <TextField
            label="Repita a senha"
            type={reveal ? 'text' : 'password'}
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            value={again}
            error={againError}
            onChange={(event) => {
              setAgain(event.target.value);
              setAgainError(null);
            }}
          />
        ) : null}

        <button type="button" className={styles.reveal} onClick={() => setReveal(!reveal)}>
          {reveal ? 'Esconder senha' : 'Mostrar senha'}
        </button>

        <div className={styles.actions}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? 'Entrando...' : creating ? 'Criar e entrar' : 'Entrar'}
          </Button>
        </div>

        <button
          type="button"
          className={styles.reveal}
          disabled={busy}
          onClick={() => switchMode(creating ? 'in' : 'up')}
        >
          {creating ? 'Já tenho conta: entrar' : 'Não tenho conta: criar uma'}
        </button>
      </form>
    </Sheet>
  );
}
