/**
 * Regras do e-mail e da senha do login, separadas da tela e da rede.
 *
 * O servidor confere tudo de novo - o que acontece aqui e so avisar a pessoa
 * antes de gastar uma ida ate o Supabase, com texto pronto para a tela.
 */

/**
 * Tamanho minimo da senha.
 *
 * O Supabase recusa menos de 6 por padrao; 8 e um pouco mais folgado que o
 * minimo dele, entao o que passa aqui tambem passa la.
 */
export const MIN_PASSWORD_LENGTH = 8;

/** E-mail como ele vai para o servidor: sem espacos e em minusculas. */
export function normalizeEmail(text: string): string {
  return text.trim().toLowerCase();
}

/**
 * Conferencia proposital de so tres coisas: tem arroba, tem algo antes e
 * depois dela, e tem um ponto no dominio. Validar e-mail por expressao
 * completa recusa enderecos legitimos; quem decide de verdade e o servidor.
 */
export function validateEmail(text: string): string | null {
  const clean = normalizeEmail(text);
  if (clean === '') return 'Escreva seu e-mail.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return 'Escreva um e-mail válido.';

  return null;
}

export function validatePassword(text: string): string | null {
  if (text === '') return 'Escreva uma senha.';
  if (text.length < MIN_PASSWORD_LENGTH) {
    return `A senha precisa de pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }

  return null;
}

/** Na criacao da conta, a senha e digitada duas vezes. */
export function validatePasswordAgain(password: string, again: string): string | null {
  if (again === '') return 'Repita a senha.';
  if (again !== password) return 'As duas senhas não são iguais.';

  return null;
}
