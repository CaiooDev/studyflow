/**
 * As preferencias do cronometro neste aparelho.
 *
 * Ficam no `localStorage`, como o tema e as dos cartoes: sao do aparelho, nao
 * do estudo. A duracao do temporizador entra aqui para o atalho da proxima vez
 * ja vir certo; o bipe, porque quem estuda na biblioteca desliga num celular e
 * nao no outro. As regras (limites, leitura desconfiada) estao em
 * `domain/countdown.ts`.
 */
import { useCallback, useEffect, useState } from 'react';
import { readString, writeString } from '../../app/storage.ts';
import { clampDuration, readDuration } from '../../domain/countdown.ts';

export const DURATION_KEY = 'studyflow.timer.duration';
export const ALARM_KEY = 'studyflow.timer.alarm';

/** Avisa as outras telas abertas no mesmo app que a preferencia mudou. */
const CHANGED_EVENT = 'studyflow:timersettings';

export interface TimerSettings {
  /** Duracao do temporizador, em milissegundos. */
  durationMs: number;
  /** Tocar um bipe quando o temporizador zerar. */
  alarm: boolean;
}

export function loadTimerSettings(): TimerSettings {
  return {
    durationMs: readDuration(readString(DURATION_KEY)),
    // Sem nada guardado, o bipe vem ligado: um temporizador mudo so avisa
    // quem esta olhando para a tela.
    alarm: readString(ALARM_KEY) !== 'false',
  };
}

export function saveTimerSettings(patch: Partial<TimerSettings>): TimerSettings {
  if (patch.durationMs !== undefined) {
    writeString(DURATION_KEY, String(clampDuration(patch.durationMs)));
  }
  if (patch.alarm !== undefined) writeString(ALARM_KEY, patch.alarm ? 'true' : 'false');

  const next = loadTimerSettings();
  window.dispatchEvent(new Event(CHANGED_EVENT));

  return next;
}

export interface TimerSettingsState extends TimerSettings {
  setDurationMs: (ms: number) => void;
  setAlarm: (alarm: boolean) => void;
}

/**
 * As preferencias, sempre em dia.
 *
 * O evento proprio existe porque a aba do cronometro e os Ajustes podem estar
 * montados ao mesmo tempo: desligar o bipe la tem que valer aqui na hora.
 */
export function useTimerSettings(): TimerSettingsState {
  const [settings, setSettings] = useState<TimerSettings>(loadTimerSettings);

  useEffect(() => {
    const sync = () => setSettings(loadTimerSettings());

    window.addEventListener(CHANGED_EVENT, sync);
    // `storage` cobre a mesma conta aberta em outra aba do navegador.
    window.addEventListener('storage', sync);

    return () => {
      window.removeEventListener(CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const change = useCallback((patch: Partial<TimerSettings>) => {
    setSettings(saveTimerSettings(patch));
  }, []);

  return {
    ...settings,
    setDurationMs: (durationMs) => change({ durationMs }),
    setAlarm: (alarm) => change({ alarm }),
  };
}
