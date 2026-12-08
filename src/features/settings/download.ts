/**
 * Salva um texto como arquivo. No Android isso baixa direto; no iPhone o Safari
 * abre a tela de compartilhar, de onde da para salvar em Arquivos.
 */
export function downloadText(fileName: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';

  document.body.append(link);
  link.click();
  link.remove();

  // Solta a URL depois, para nao cortar um download que acabou de comecar.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
