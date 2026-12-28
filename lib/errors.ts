/**
 * Transforma um erro técnico em uma frase que qualquer pessoa entende.
 * O detalhe original vai para o console, para quem for investigar.
 */
export function friendlyError(error: { message?: string; code?: string } | null | undefined, action = "salvar"): string {
  const message = error?.message ?? "";
  console.error(`[helivo] falha ao ${action}:`, error?.code ?? "", message);
  if (/failed to fetch|load failed|networkerror|fetch failed|network request/i.test(message)) {
    return "Sem internet. Confira a conexão e tente de novo.";
  }
  if (/jwt|token|not authenticated|session/i.test(message) || error?.code === "PGRST301") {
    return "Sua sessão terminou. Saia e entre de novo.";
  }
  return `Não deu para ${action} agora. Tente de novo em instantes.`;
}
