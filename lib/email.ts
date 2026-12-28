/**
 * Envio de e-mail pelo Resend (https://resend.com). Use só no servidor.
 *
 * Para ligar, preencha no .env.local:
 *   RESEND_API_KEY=chave criada no painel do Resend
 *   EMAIL_FROM=Helivo <avisos@seudominio.com.br>   (o domínio precisa estar verificado lá)
 * Sem os dois, nada é enviado e o site funciona normalmente.
 */
const API = "https://api.resend.com/emails";

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** O Resend ignora um segundo envio com a mesma chave (evita aviso repetido). */
  key: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(email: Email): Promise<boolean> {
  if (!isEmailConfigured()) return false;
  const { key, ...message } = email;
  const send = () =>
    fetch(API, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, ...message, to: [message.to] }),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

  try {
    let res = await send().catch(() => null);
    // Falha de rede ou do serviço: tenta mais uma vez, com a mesma chave
    if (!res || res.status >= 500) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      res = await send();
    }
    if (res.ok) return true;
    console.error("[email] recusado:", res.status, (await res.text()).slice(0, 300));
  } catch (error) {
    console.error("[email] falhou:", error instanceof Error ? error.message : error);
  }
  return false;
}
