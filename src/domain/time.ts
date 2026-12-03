/**
 * Funcoes puras de tempo, usadas pelo cronometro e pelas estatisticas.
 * Nada aqui conhece React nem o banco.
 */

export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * Relogio do cronometro: "MM:SS" ate uma hora, depois "H:MM:SS".
 * Valores negativos viram zero.
 */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / SECOND_MS));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Duracao em texto curto para listas e totais: "2h 05min", "45min", "0min".
 * Arredonda para baixo: 59 segundos ainda sao "0min".
 */
export function formatDuration(ms: number): string {
  const total = Math.max(0, ms);
  const hours = Math.floor(total / HOUR_MS);
  const minutes = Math.floor((total % HOUR_MS) / MINUTE_MS);

  return hours > 0 ? `${hours}h ${pad(minutes)}min` : `${minutes}min`;
}
