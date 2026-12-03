import { useState } from 'react';
import type { FormEvent } from 'react';
import { Sheet } from '../../ui/Sheet.tsx';
import { Button } from '../../ui/Button.tsx';
import { TextField } from '../../ui/TextField.tsx';
import { SyncError } from './client.ts';
import type { LoginResult } from './useSync.ts';
import styles from './SyncCard.module.css';

interface LoginSheetProps {
  askCode: (email: string) => Promise<void>;
  enter: (email: string, code: string) => Promise<LoginResult>;
  onEntered: (result: LoginResult) => void;
  onClose: () => void;
}

const CODE_LENGTH = 6;

function describe(error: unknown): string {
  if (error instanceof SyncError) return error.message;
  return 'Não foi possível agora. Tente de novo em instantes.';
}

/**
 * Login em dois passos: o e-mail e depois o codigo de 6 digitos que chega nele.
 *
 * E codigo, e nao link, de proposito: no iPhone o link do e-mail abre no
 * Safari, fora do app instalado, e a sessao ficaria no lugar errado.
 */
export function LoginSheet({ askCode, enter, onEntered, onClose }: LoginSheetProps) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAskCode(event: FormEvent) {
    event.preventDefault();

    const clean = email.trim();
    if (!clean.includes('@')) {
      setError('Escreva um e-mail válido.');
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await askCode(clean);
      setStep('code');
    } catch (problem) {
      setError(describe(problem));
    } finally {
      setBusy(false);
    }
  }

  async function handleEnter(event: FormEvent) {
    event.preventDefault();

    const clean = code.trim();
    if (clean.length !== CODE_LENGTH) {
      setError(`O código tem ${CODE_LENGTH} dígitos.`);
      return;
    }

    setBusy(true);
    setError(null);

    try {
      onEntered(await enter(email, clean));
    } catch (problem) {
      setError(describe(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Entrar para sincronizar" onClose={onClose}>
      {step === 'email' ? (
        <form className={styles.form} onSubmit={(event) => void handleAskCode(event)}>
          <p className={styles.text}>
            Enviamos um código de {CODE_LENGTH} dígitos para o seu e-mail. Não precisa de senha.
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
            error={error}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(null);
            }}
          />

          <div className={styles.actions}>
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit" disabled={busy}>
              {busy ? 'Enviando...' : 'Enviar código'}
            </Button>
          </div>
        </form>
      ) : (
        <form className={styles.form} onSubmit={(event) => void handleEnter(event)}>
          <p className={styles.text}>
            Digite o código que chegou em <strong>{email.trim()}</strong>. Ele vale por 1 hora.
          </p>

          <TextField
            label="Código"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            placeholder="000000"
            className={styles.code}
            value={code}
            error={error}
            onChange={(event) => {
              // So digitos: colar o codigo do e-mail as vezes traz espacos.
              setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
              setError(null);
            }}
          />

          <div className={styles.actions}>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setStep('email');
                setCode('');
                setError(null);
              }}
            >
              Trocar e-mail
            </Button>
            <Button variant="primary" type="submit" disabled={busy}>
              {busy ? 'Entrando...' : 'Entrar'}
            </Button>
          </div>

          <Button
            variant="ghost"
            block
            disabled={busy}
            onClick={() => {
              void (async () => {
                setBusy(true);
                setError(null);
                try {
                  await askCode(email);
                } catch (problem) {
                  setError(describe(problem));
                } finally {
                  setBusy(false);
                }
              })();
            }}
          >
            Reenviar código
          </Button>
        </form>
      )}
    </Sheet>
  );
}
