"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";

const TRIES = 4;
const WAIT_MS = 4000;

const TEXT: Record<string, string> = {
  active: "Pagamento confirmado. Sua assinatura está ativa!",
  pending: "Seu pagamento ainda está em processamento. Pix costuma cair na hora; boleto pode levar alguns dias.",
  rejected: "O pagamento não foi aprovado. Você pode tentar de novo com outra forma de pagamento.",
  reversed: "Este pagamento foi estornado.",
  ignored: "Não encontramos este pagamento na sua conta. Se você pagou, fale com o suporte.",
  error: "Não deu para conferir o pagamento agora. Se ele foi aprovado, sua conta será liberada em instantes.",
};

/** Confere o pagamento assim que o cliente volta do Mercado Pago. */
export default function ConfirmPayment({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [state, setState] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void (async () => {
      let last = "error";
      for (let i = 0; i < TRIES; i++) {
        if (i > 0) await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
        const res = await fetch("/api/checkout/confirmar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId }),
        }).catch(() => null);
        const data = (await res?.json().catch(() => null)) as { status?: string } | null | undefined;
        last = res?.ok && data?.status ? data.status : "error";
        // Só vale insistir enquanto a resposta ainda pode mudar
        if (last !== "pending" && last !== "error") break;
      }
      setState(last);
      // Conta liberada: recarrega o painel, que mostra a confirmação
      if (last === "active") router.replace("/dashboard?pagamento=sucesso");
      // Nos outros casos só tira o número do endereço e mantém o aviso na tela
      else window.history.replaceState(null, "", window.location.pathname);
    })();
  }, [paymentId, router]);

  const good = state === "active";
  return (
    <div
      role="status"
      className={`flex items-center justify-center gap-2 px-4 py-3 text-center text-sm font-medium ${
        good ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"
      }`}
    >
      {state === null && <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" />}
      {state === null ? "Conferindo o seu pagamento..." : (TEXT[state] ?? TEXT.error)}
    </div>
  );
}
