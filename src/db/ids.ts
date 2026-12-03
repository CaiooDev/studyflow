/** Geracao de ids e carimbo de tempo, num lugar so. */

/**
 * UUID gerado no aparelho. `crypto.randomUUID` existe em todo navegador atual,
 * mas so em paginas seguras (https ou localhost) - a reserva cobre o resto.
 */
export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  // Marca a versao 4 e a variante, como manda o formato de UUID.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Agora, em milissegundos. */
export function now(): number {
  return Date.now();
}
