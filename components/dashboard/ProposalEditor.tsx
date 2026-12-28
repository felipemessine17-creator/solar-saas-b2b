"use client";

import { fetchCityGeneration } from "@/lib/city-sun";
import { AUTO_GENERATION } from "@/lib/solar";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, ExternalLink, LoaderCircle, MessageCircle, X } from "lucide-react";
import ProposalView from "@/components/public/ProposalView";
import { addDays, dayInBrazil, greetingName, shortDay } from "@/lib/follow-up";
import { whatsappLink } from "@/lib/format";
import {
  suggestInstallment,
  buildContent,
  initialForm,
  proposalStatus,
  type Proposal,
  type ProposalContent,
  type ProposalForm,
} from "@/lib/proposal";
import type { Lead, Profile } from "@/lib/types";

interface Props {
  lead: Lead;
  profile: Profile;
  current: Proposal | null;
  onCreate: (
    leadId: string,
    content: ProposalContent,
    validUntil: string,
  ) => Promise<{ proposal: Proposal; error: null } | { proposal: null; error: string }>;
  onClose: () => void;
}

const VALID_DAYS = 10;
const input =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-slate-500 focus:ring-4 focus:ring-slate-100";
const mainButton =
  "flex min-h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 font-semibold text-white hover:bg-slate-800 disabled:opacity-60";
const lightButton =
  "flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-4 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50";

/** Espera o sol da cidade antes de abrir, para a proposta já nascer com os números certos. */
export default function ProposalEditor(props: Props) {
  const { lead, profile } = props;
  const auto = Number(profile.generation_kwh_per_kwp) === AUTO_GENERATION && lead.city !== "" && lead.state !== "";
  const [generation, setGeneration] = useState<number | null>(auto ? null : Number(profile.generation_kwh_per_kwp));

  useEffect(() => {
    if (!auto) return;
    let alive = true;
    void fetchCityGeneration(lead.state, lead.city).then((g) => alive && setGeneration(g ?? AUTO_GENERATION));
    return () => {
      alive = false;
    };
  }, [auto, lead.state, lead.city]);

  if (generation === null) {
    return (
      <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50">
        <p className="flex items-center gap-2 rounded-2xl bg-white px-5 py-4 font-medium text-slate-800">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Preparando a proposta...
        </p>
      </div>
    );
  }
  return <Editor {...props} profile={{ ...profile, generation_kwh_per_kwp: generation }} />;
}

function Editor({ lead, profile, current, onCreate, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const today = dayInBrazil(new Date());
  const [step, setStep] = useState<"pronta" | "editar" | "conferir">(current ? "pronta" : "editar");
  const [form, setForm] = useState<ProposalForm>(() => initialForm(lead, profile, current, addDays(today, VALID_DAYS)));
  const ownInstallment = useRef(Boolean(current));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  useEffect(() => {
    dialog.current?.scrollTo({ top: 0 });
  }, [step]);

  const built = useMemo(() => buildContent(form, lead, profile), [form, lead, profile]);

  function set(key: keyof ProposalForm, value: string) {
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "installment_value") ownInstallment.current = true;
      // A parcela acompanha o preço, a menos que o integrador tenha digitado a dele
      if ((key === "price" || key === "installments") && !ownInstallment.current) {
        next.installment_value = suggestInstallment(next, Number(profile.monthly_interest_rate));
      }
      return next;
    });
    setDirty(true);
    setError(null);
  }

  function close() {
    if (dirty && !window.confirm("Sair sem salvar esta proposta?")) return;
    onClose();
  }

  function review() {
    if (built.error !== null) return setError(built.error);
    if (!form.valid_until || form.valid_until < today || form.valid_until > addDays(today, 180))
      return setError("A validade deve ficar entre hoje e 180 dias.");
    setError(null);
    setStep("conferir");
  }

  async function save() {
    if (!built.content) return;
    setSaving(true);
    const result = await onCreate(lead.id, built.content, form.valid_until);
    setSaving(false);
    if (result.error !== null) return setError(result.error);
    setError(null);
    setDirty(false);
    setStep("pronta");
  }

  const url = current ? `${window.location.origin}/proposta/${current.token}` : "";
  const sender = profile.consultant_name || profile.company_name;
  const message = current
    ? `Oi, ${greetingName(lead.name)}! Aqui é ${sender}. Preparei a sua proposta de energia solar: ${url}\n\nEla vale até ${shortDay(
        current.valid_until,
      )}. Qualquer dúvida, me chama por aqui.`
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Não deu para copiar. Selecione o link e copie.");
    }
  }

  const field = (key: keyof ProposalForm, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm font-medium text-slate-800">
      {label}
      <input className={`${input} mt-1`} value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );
  const area = (key: keyof ProposalForm, label: string, rows: number, placeholder = "") => (
    <label className="block text-sm font-medium text-slate-800">
      {label}
      <textarea
        className={`${input} mt-1`}
        rows={rows}
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="proposta-titulo"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-slate-100 text-slate-900 backdrop:bg-slate-900/50 sm:m-auto sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-3xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 sm:px-6">
        <h2 id="proposta-titulo" className="min-w-0 truncate font-bold">
          {step === "pronta"
            ? `Proposta de ${lead.name}`
            : step === "editar"
              ? `Montar proposta: ${lead.name}`
              : "Confira antes de salvar"}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Fechar"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
            {error}
          </p>
        )}

        {step === "pronta" && current && (
          <>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <p className="text-lg font-bold">{proposalStatus(current, today).text}</p>
              <p className="text-sm text-slate-600">
                Versão {current.version}, válida até {shortDay(current.valid_until)}
              </p>
              {current.response_message && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <strong>Recado do cliente:</strong> {current.response_message}
                </p>
              )}
            </div>
            {current.valid_until >= today && (
              <a
                href={whatsappLink(lead.whatsapp, message)}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-13 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 font-semibold text-white hover:bg-emerald-800"
              >
                <MessageCircle className="h-5 w-5" /> Enviar pelo WhatsApp
              </a>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={copy} className={lightButton}>
                {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copiado" : "Copiar link"}
              </button>
              <a href={`${url}?previa=1`} target="_blank" rel="noreferrer" className={lightButton}>
                <ExternalLink className="h-4 w-4" /> Ver prévia
              </a>
            </div>
            <button type="button" onClick={() => setStep("editar")} className={`${lightButton} w-full`}>
              Fazer nova versão
            </button>
            <p className="text-center text-sm text-slate-600">
              Ao salvar uma nova versão, o link antigo para de funcionar.
              {current.response === "aceita" && " O cliente já aceitou esta, então combine com ele antes."}
            </p>
          </>
        )}

        {step === "editar" && (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              review();
            }}
          >
            <fieldset className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <legend className="float-left mb-3 w-full font-bold">Sistema</legend>
              <div className="clear-both grid grid-cols-2 gap-3">
                {field("panels_count", "Placas", { inputMode: "numeric" })}
                {field("panel_power_w", "Potência de cada (W)", { inputMode: "numeric" })}
              </div>
              {field("panel_brand", "Marca das placas", { placeholder: "Opcional" })}
              {field("inverter", "Inversor", { placeholder: "Marca, modelo e potência" })}
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <legend className="float-left mb-3 w-full font-bold">Preço</legend>
              <div className="clear-both">{field("price", "À vista (R$)", { inputMode: "decimal" })}</div>
              <div className="grid grid-cols-2 gap-3">
                {field("installments", "Parcelas", { inputMode: "numeric", placeholder: "Sem parcelas" })}
                {field("installment_value", "Valor da parcela (R$)", { inputMode: "decimal" })}
              </div>
              <p className="text-sm text-slate-600">
                A parcela é calculada com os juros da sua empresa. Se o banco passar outro valor, digite por cima.
              </p>
              {area("payment_terms", "Condições de pagamento", 2, "Ex.: 30% na assinatura e o restante na instalação")}
            </fieldset>

            <fieldset className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <legend className="float-left mb-3 w-full font-bold">Condições</legend>
              <div className="clear-both">
                {field("valid_until", "Válida até", { type: "date", min: today, max: addDays(today, 180) })}
              </div>
              {field("deadline", "Prazo de instalação", { placeholder: "Ex.: até 30 dias após a homologação" })}
              {area("warranties", "Garantias", 3, "Ex.: placas, inversor e instalação")}
              {area("included", "O que está incluso (um item por linha)", 5)}
              {area("intro", "Mensagem para o cliente (opcional)", 3)}
            </fieldset>

            <button type="submit" className={`${mainButton} w-full`}>
              Conferir proposta
            </button>
          </form>
        )}

        {step === "conferir" && built.content && (
          <>
            <ProposalView content={built.content} companyName={profile.company_name} validUntil={form.valid_until} />
            <div className="sticky bottom-0 -mx-4 -mb-4 flex gap-2 border-t border-slate-200 bg-white p-4 sm:-mx-6 sm:-mb-6 sm:px-6">
              <button type="button" onClick={() => setStep("editar")} className={lightButton} disabled={saving}>
                <ArrowLeft className="h-4 w-4" /> Voltar
              </button>
              <button type="button" onClick={save} disabled={saving} className={`${mainButton} flex-1`}>
                {saving && <LoaderCircle className="h-5 w-5 animate-spin" />} Salvar e gerar link
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
