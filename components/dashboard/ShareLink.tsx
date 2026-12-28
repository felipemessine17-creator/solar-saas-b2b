"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, X } from "lucide-react";
import type { Profile } from "@/lib/types";

interface Props {
  profile: Profile;
  url: string;
  /** Chamado quando o link foi copiado ou aberto no WhatsApp. */
  onShared: () => void;
  onClose: () => void;
}

function defaultMessage(profile: Profile, url: string): string {
  const who = profile.consultant_name?.trim();
  const intro = who ? `Oi! Aqui é ${who}, da ${profile.company_name}.` : `Oi! Aqui é da ${profile.company_name}.`;
  return `${intro} Neste link você vê quanto pode economizar com energia solar. É só informar o valor da sua conta de luz:\n${url}`;
}

/** Tudo o que se faz com o link da empresa, num lugar só. */
export default function ShareLink({ profile, url, onShared, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState(() => defaultMessage(profile, url));
  const [copied, setCopied] = useState<"sim" | "nao" | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("sim");
      onShared();
    } catch {
      setCopied("nao");
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="meu-link"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-3xl bg-white p-5 text-slate-900 backdrop:bg-slate-900/50 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="meu-link" className="text-xl font-bold">
          Meu link
        </h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Fechar"
          className="-mr-2 -mt-2 grid h-11 w-11 place-items-center rounded-full text-slate-600 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <p className="mt-1 text-slate-600">
        O cliente faz a conta sozinho e o contato dele aparece aqui para você chamar.
      </p>

      <label className="mt-5 block">
        <span className="mb-1 block text-sm font-semibold">Mensagem para enviar</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={6}
          className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-slate-500 focus:ring-4 focus:ring-slate-100"
        />
      </label>
      {!message.includes(url) && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700">
          O link saiu da mensagem.{" "}
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => setMessage((m) => `${m.trimEnd()}\n${url}`)}
          >
            Colocar de volta
          </button>
        </p>
      )}

      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer"
        onClick={onShared}
        className="mt-4 flex min-h-13 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800"
      >
        <MessageCircle className="h-5 w-5" /> Enviar pelo WhatsApp
      </a>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={copy}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold ring-1 ring-slate-300 hover:bg-slate-50"
        >
          {copied === "sim" ? <Check className="h-5 w-5 text-emerald-700" /> : <Copy className="h-5 w-5" />}
          {copied === "sim" ? "Link copiado" : "Copiar só o link"}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold ring-1 ring-slate-300 hover:bg-slate-50"
        >
          <ExternalLink className="h-5 w-5" /> Ver como cliente
        </a>
      </div>
      <p className="mt-4 break-all text-sm text-slate-600">
        {copied === "nao" ? "Não deu para copiar sozinho. Segure o dedo no endereço: " : ""}
        <span className="select-all font-medium text-slate-800">{url}</span>
      </p>
      <p className="mt-2 text-sm text-slate-600">Coloque também no perfil do Instagram e no status do WhatsApp.</p>
    </dialog>
  );
}
