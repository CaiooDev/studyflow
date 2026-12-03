import { readFlag, writeFlag } from '../../app/storage.ts';

export const WELCOME_SEEN_KEY = 'studyflow.welcomeSeen';

/** Se as boas-vindas ja foram vistas neste aparelho. */
export function welcomeSeen(): boolean {
  return readFlag(WELCOME_SEEN_KEY);
}

export function markWelcomeSeen(): void {
  writeFlag(WELCOME_SEEN_KEY, true);
}
