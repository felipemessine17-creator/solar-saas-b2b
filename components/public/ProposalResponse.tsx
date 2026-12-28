"use client";

import { useEffect, useState } from "react";
import { CircleCheckBig, LoaderCircle, MessageCircle } from "lucide-react";
import type { ProposalResponse as Response } from "@/lib/proposal";

interface Props {
  token: string;
  initialResponse: Response | null;
  /** Integrador conferindo o próprio link: não conta visita nem responde. */
  preview: boolean;
  whatsappUrl: string | null;
}

export default function ProposalResponse({ token, initialResponse, preview, whatsappUrl }: Props) {
  const [response, setResponse] = useState(initialResponse);
  const [step, setStep] = useState<"inicio" | "aceitar" | "ajustar">("inicio");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A prévia de link do WhatsApp não roda este código, então não conta como visita
  useEffect(() => {
    if (preview) return;
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible") {
        void fetch(`/api/proposta/${token}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "visita" }),
        }).catch(() => undefined);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [preview, token]);

  async function send(action: Response) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/proposta/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, message }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error);
      }
      setResponse(action);
      setStep("inicio");
    } catch (e) {
      setError((e instanceof Error && e.message) || "Não deu para enviar agora. Tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  const main =
    "flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-3.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60";
  const second =
    "flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-60";

  const whatsapp = whatsappUrl && (
    <a href={whatsappUrl} target="_blank" rel="noreferrer" className={second}>
      <MessageCircle className="h-5 w-5" /> Tirar dúvidas no WhatsApp
    </a>
  );

  return (
    <section className="space-y-3 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6" aria-live="polite">
      {preview && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Esta é a sua prévia. Os botões só funcionam para o cliente.
        </p>
      )}

      {response === "aceita" ? (
        <>
          <p className="flex items-start gap-2 font-semibold text-emerald-800">
            <CircleCheckBig className="mt-0.5 h-5 w-5 shrink-0" /> Proposta aceita. A empresa vai falar com você sobre os
            próximos passos.
          </p>
          {whatsapp}
        </>
      ) : step === "aceitar" ? (
        <>
          <h2 className="text-lg font-bold text-slate-900">Confirmar o aceite?</h2>
          <p className="text-sm leading-relaxed text-slate-700">
            Isto avisa a empresa que você quer seguir com esta proposta. O contrato é assinado depois, direto com ela, após a
            visita técnica.
          </p>
          <button type="button" className={main} disabled={saving} onClick={() => send("aceita")}>
            {saving && <LoaderCircle className="h-5 w-5 animate-spin" />} Confirmar
          </button>
          <button type="button" className={second} disabled={saving} onClick={() => setStep("inicio")}>
            Voltar
          </button>
        </>
      ) : step === "ajustar" ? (
        <>
          <label htmlFor="ajuste" className="block text-lg font-bold text-slate-900">
            O que você gostaria de mudar?
          </label>
          <textarea
            id="ajuste"
            rows={4}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ex.: queria ver com menos placas"
            className="w-full rounded-xl border border-slate-300 p-3 text-base text-slate-900 outline-none focus:border-slate-500"
          />
          <button type="button" className={main} disabled={saving || message.trim().length < 3} onClick={() => send("ajuste")}>
            {saving && <LoaderCircle className="h-5 w-5 animate-spin" />} Enviar pedido
          </button>
          <button type="button" className={second} disabled={saving} onClick={() => setStep("inicio")}>
            Voltar
          </button>
        </>
      ) : (
        <>
          {response === "ajuste" && (
            <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              Pedido de ajuste enviado. A empresa vai preparar uma nova proposta.
            </p>
          )}
          <button type="button" className={main} disabled={preview} onClick={() => setStep("aceitar")}>
            Aceitar proposta
          </button>
          <button type="button" className={second} disabled={preview} onClick={() => setStep("ajustar")}>
            Pedir ajuste
          </button>
          {whatsapp}
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
