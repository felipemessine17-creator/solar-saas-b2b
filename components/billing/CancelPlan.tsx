"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { formatBRL } from "@/lib/format";

interface Props {
  /** Valor que volta se cancelar agora. null = fora do prazo de devolução. */
  refund: { total: number; lastDay: string } | null;
  /** "24 de janeiro de 2027" quando há assinatura paga em vigor. */
  activeUntil: string | null;
  supportWhatsapp: string;
}

export default function CancelPlan({ refund, activeUntil, supportWhatsapp }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<"inicio" | "confirmar" | "enviando">("inicio");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setStep("enviando");
    setError(null);
    const res = await fetch("/api/checkout/cancelar", { method: "POST" }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { status?: string; error?: string } | null | undefined;
    if (!res?.ok || !data?.status) {
      setError(data?.error ?? "Sem internet. Confira a conexão e tente de novo.");
      setStep("inicio");
      return;
    }
    setDone(
      data.status === "pending"
        ? "Pedido recebido. O Mercado Pago está processando a devolução, e o acesso termina quando ela for concluída."
        : "Assinatura cancelada e dinheiro devolvido. Ele volta pelo mesmo meio do pagamento. No cartão, pode aparecer só na próxima fatura.",
    );
    router.refresh();
  }

  if (!done && !refund && !activeUntil) return null;

  return (
    <section className="mx-auto mt-12 max-w-4xl rounded-3xl bg-white p-6 ring-1 ring-slate-200">
      <h2 className="text-lg font-bold text-slate-900">Cancelar</h2>

      {done ? (
        <p role="status" className="mt-2 text-emerald-800">
          {done}
        </p>
      ) : refund ? (
        <>
          <p className="mt-2 text-slate-600">
            Não gostou? Cancele até {refund.lastDay} e receba {formatBRL(refund.total)} de volta.
          </p>
          {step === "inicio" ? (
            <button
              type="button"
              onClick={() => setStep("confirmar")}
              className="mt-4 min-h-12 w-full rounded-xl px-5 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 sm:w-auto"
            >
              Cancelar e receber de volta
            </button>
          ) : (
            <div className="mt-4 rounded-2xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">Cancelar agora?</p>
              <p className="mt-1 text-slate-600">
                O acesso pago termina na hora. Os seus clientes continuam guardados, caso você volte.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={cancel}
                  disabled={step === "enviando"}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-700 px-5 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {step === "enviando" && <LoaderCircle className="h-5 w-5 animate-spin" />}
                  {step === "enviando" ? "Cancelando..." : `Sim, devolver ${formatBRL(refund.total)}`}
                </button>
                <button
                  type="button"
                  onClick={() => setStep("inicio")}
                  disabled={step === "enviando"}
                  className="min-h-12 rounded-xl bg-white px-5 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100 disabled:opacity-60"
                >
                  Continuar assinando
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="mt-2 text-slate-600">
          Para cancelar, é só não renovar. Nada é cobrado sozinho, e você usa tudo até {activeUntil}.
        </p>
      )}

      {error && (
        <div role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
          {supportWhatsapp && (
            <a
              href={`https://wa.me/${supportWhatsapp}?text=${encodeURIComponent("Olá! Quero cancelar o Helivo e receber o dinheiro de volta.")}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 flex min-h-11 items-center font-semibold underline underline-offset-2"
            >
              Falar com o suporte
            </a>
          )}
        </div>
      )}
    </section>
  );
}
