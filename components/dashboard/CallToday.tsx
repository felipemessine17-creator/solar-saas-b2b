"use client";

import { useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  CircleCheckBig,
  Flame,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  Snowflake,
  Thermometer,
  Undo2,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import {
  addDays,
  applyOutcome,
  contactedToday,
  dayInBrazil,
  LOSS_REASONS,
  MAX_ATTEMPTS,
  shortDay,
  skipSunday,
  type CallList,
  type FollowUp,
  type OutcomeInput,
} from "@/lib/follow-up";
import { formatBRL, formatBRLShort, formatPhoneBR, toWhatsappNumber, whatsappLink } from "@/lib/format";
import type { Lead, LeadNote, LeadStatus, LeadTemperature } from "@/lib/types";
import type { Proposal } from "@/lib/proposal";
import ProposalActions from "./ProposalActions";
import type { LeadPatch } from "./useLeads";

const TEMP: Record<LeadTemperature, { label: string; Icon: LucideIcon; badge: string; border: string }> = {
  quente: { label: "Quente", Icon: Flame, badge: "bg-red-50 text-red-700 ring-red-200", border: "border-l-red-500" },
  morno: { label: "Morno", Icon: Thermometer, badge: "bg-amber-50 text-amber-700 ring-amber-200", border: "border-l-amber-400" },
  frio: { label: "Frio", Icon: Snowflake, badge: "bg-sky-50 text-sky-700 ring-sky-200", border: "border-l-sky-400" },
};

interface Props {
  leads: Lead[];
  /** null até o navegador saber que dia é hoje (evita diferença com o servidor). */
  list: CallList | null;
  error: string | null;
  onUpdate: (id: string, patch: LeadPatch) => Promise<boolean>;
  proposals: ReadonlyMap<string, Proposal>;
  onOpenProposal: (leadId: string) => void;
  onAdd: () => void;
  onShare: () => void;
}

interface Undo {
  id: string;
  summary: string;
  status: LeadStatus;
  notes: LeadNote[];
}

export default function CallToday({ leads, list, error, onUpdate, proposals, onOpenProposal, onAdd, onShare }: Props) {
  const [undo, setUndo] = useState<Undo | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  if (!list) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <LoaderCircle className="h-6 w-6 animate-spin" aria-label="Carregando" />
      </div>
    );
  }

  const today = dayInBrazil(new Date());
  const doneToday = leads.filter((l) => contactedToday(l, today)).length;
  const value = list.due.reduce((sum, f) => sum + Number(f.lead.estimated_price ?? 0), 0);

  async function register(item: FollowUp, input: OutcomeInput) {
    const { lead } = item;
    const { status, notes, summary } = applyOutcome(lead, input, new Date());
    setSavingId(lead.id);
    const ok = await onUpdate(lead.id, { status, notes });
    setSavingId(null);
    if (ok) setUndo({ id: lead.id, summary, status: lead.status, notes: lead.notes });
  }

  async function undoLast() {
    if (!undo) return;
    const ok = await onUpdate(undo.id, { status: undo.status, notes: undo.notes });
    if (ok) setUndo(null);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {list.due.length === 0
              ? "Ninguém para chamar agora"
              : list.due.length === 1
                ? "1 pessoa para chamar hoje"
                : `${list.due.length} pessoas para chamar hoje`}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {list.due.length > 0 && value > 0 && <>{formatBRLShort(value)} em sistemas estimados. </>}
            {doneToday > 0 &&
              (doneToday === 1 ? "1 contato registrado hoje." : `${doneToday} contatos registrados hoje.`)}
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
        >
          <UserPlus className="h-4 w-4" /> Cadastrar cliente
        </button>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}

      {undo && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 py-2 pl-4 pr-2 text-sm text-emerald-900 ring-1 ring-emerald-200"
        >
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" /> {undo.summary}
          </span>
          <button
            type="button"
            onClick={undoLast}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 font-semibold hover:bg-emerald-100"
          >
            <Undo2 className="h-4 w-4" /> Desfazer
          </button>
        </div>
      )}

      {list.due.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-14 text-center shadow-sm ring-1 ring-slate-200">
          <CircleCheckBig className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="mt-3 text-sm text-slate-600">
            {leads.length === 0
              ? "Quando alguém fizer uma simulação no seu link, aparece aqui."
              : "Os próximos contatos aparecem aqui no dia certo."}
          </p>
          {leads.length === 0 && (
            <button
              type="button"
              onClick={onShare}
              className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-700 px-5 font-semibold text-white hover:bg-emerald-800"
            >
              <Share2 className="h-5 w-5" /> Enviar o meu link
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {list.due.map((item) => (
            <CallCard
              key={`${item.lead.id}-${item.lead.notes.length}-${item.kind}`}
              item={item}
              startOpen={list.due.length === 1}
              today={today}
              saving={savingId === item.lead.id}
              onRegister={(input) => register(item, input)}
              proposal={proposals.get(item.lead.id) ?? null}
              onOpenProposal={() => onOpenProposal(item.lead.id)}
            />
          ))}
        </ul>
      )}

      {list.upcoming.length > 0 && (
        <section className="pt-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <CalendarDays className="h-4 w-4" /> Próximos dias
          </h2>
          <ul className="mt-2 divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
            {list.upcoming.slice(0, 8).map(({ lead, dueOn, kind }) => (
              <li key={lead.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 truncate text-slate-800">
                  {lead.name}
                  {kind === "visita" && <span className="text-slate-500"> · visita</span>}
                </span>
                <span className="shrink-0 font-medium text-slate-600">{shortDay(dueOn)}</span>
              </li>
            ))}
          </ul>
          {list.upcoming.length > 8 && <p className="mt-2 text-xs text-slate-500">e mais {list.upcoming.length - 8}</p>}
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

type Panel = "respondeu" | "visita" | "perdeu" | null;

const OUTCOME_BUTTON =
  "min-h-11 rounded-xl px-3 text-sm font-medium ring-1 transition disabled:opacity-50 bg-white text-slate-700 ring-slate-200 hover:bg-slate-50 aria-pressed:bg-slate-900 aria-pressed:text-white aria-pressed:ring-slate-900";

function CallCard({
  item,
  startOpen,
  today,
  saving,
  onRegister,
  proposal,
  onOpenProposal,
}: {
  item: FollowUp;
  /** Com mais de uma pessoa, todos começam recolhidos para a fila caber na tela. */
  startOpen: boolean;
  today: string;
  saving: boolean;
  onRegister: (input: OutcomeInput) => void;
  proposal: Proposal | null;
  onOpenProposal: () => void;
}) {
  const { lead } = item;
  const [message, setMessage] = useState(item.message);
  const [open, setOpen] = useState(startOpen);
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [customDay, setCustomDay] = useState("");
  const temp =
    proposal?.response === "aceita"
      ? { label: "Aceitou", Icon: CircleCheckBig, badge: "bg-emerald-50 text-emerald-800 ring-emerald-200", border: "border-l-emerald-600" }
      : TEMP[lead.temperature];
  const toggle = (next: Panel) => setPanel((p) => (p === next ? null : next));

  const quickDays =
    panel === "visita"
      ? [
          { label: "Hoje", day: today },
          { label: "Amanhã", day: addDays(today, 1) },
        ]
      : [
          { label: "Amanhã", day: addDays(today, 1) },
          { label: "Em 3 dias", day: skipSunday(addDays(today, 3)) },
          { label: "Em 1 semana", day: skipSunday(addDays(today, 7)) },
        ];

  return (
    <li className={`rounded-2xl border-l-4 bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5 ${temp.border}`}>
      <h2>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="-m-2 flex w-[calc(100%+1rem)] items-start justify-between gap-3 rounded-xl p-2 text-left hover:bg-slate-50"
        >
          <span className="min-w-0">
            <span className="block break-words text-lg font-semibold leading-tight text-slate-900">{lead.name}</span>
            <span className="mt-1 block text-sm font-medium text-slate-700">{item.reason}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${temp.badge}`}>
              <temp.Icon className="h-3.5 w-3.5" />
              {temp.label}
            </span>
            <ChevronDown className={`h-5 w-5 text-slate-500 transition ${open ? "rotate-180" : ""}`} />
          </span>
        </button>
      </h2>

      {open && (
        <div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
            <span>Conta de {formatBRL(lead.bill_value)}</span>
            {lead.estimated_price ? <span>Sistema de {formatBRLShort(Number(lead.estimated_price))}</span> : null}
            {lead.city && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {lead.city}
                {lead.state ? `/${lead.state}` : ""}
              </span>
            )}
          </p>

          {item.clientNote && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <strong>Recado do cliente:</strong> {item.clientNote}
            </p>
          )}

          {item.attempts >= MAX_ATTEMPTS && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Já foram {item.attempts} mensagens sem resposta. Talvez seja hora de encerrar em &quot;Não vai
              fechar&quot;.
            </p>
          )}

          <div className="mt-3 rounded-xl bg-slate-50 p-3">
            {editing ? (
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={1000}
                autoFocus
                aria-label={`Mensagem para ${lead.name}`}
                className="w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-base text-slate-800 outline-none focus:border-slate-400 sm:text-sm"
              />
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{message}</p>
            )}
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="-mb-2 -ml-2 min-h-11 px-2 text-sm font-semibold text-slate-600 underline underline-offset-2 hover:text-slate-900"
            >
              {editing ? "Pronto" : "Mudar mensagem"}
            </button>
          </div>

          <div className="mt-3 flex gap-2">
            <a
              href={whatsappLink(lead.whatsapp, message)}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-5 w-5" /> Abrir WhatsApp
            </a>
            <a
              href={`tel:+${toWhatsappNumber(lead.whatsapp)}`}
              className="grid min-h-12 w-12 place-items-center rounded-xl text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
              aria-label={`Ligar para ${lead.name}, ${formatPhoneBR(lead.whatsapp.replace(/^55(?=\d{10,11}$)/, ""))}`}
            >
              <Phone className="h-5 w-5" />
            </a>
          </div>

          <ProposalActions proposal={proposal} today={today} onOpen={onOpenProposal} />

          <fieldset disabled={saving} className="mt-4 border-t border-slate-100 pt-3">
            <legend className="sr-only">Resultado do contato com {lead.name}</legend>
            <p className="mb-2 text-sm font-medium text-slate-700" aria-hidden="true">
              Como foi?
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <button type="button" className={OUTCOME_BUTTON} onClick={() => onRegister({ outcome: "sem_resposta" })}>
                Não respondeu
              </button>
              <button
                type="button"
                className={OUTCOME_BUTTON}
                aria-pressed={panel === "respondeu"}
                onClick={() => toggle("respondeu")}
              >
                Respondeu
              </button>
              <button
                type="button"
                className={OUTCOME_BUTTON}
                aria-pressed={panel === "visita"}
                onClick={() => toggle("visita")}
              >
                Marcou visita
              </button>
              <button type="button" className={OUTCOME_BUTTON} onClick={() => onRegister({ outcome: "fechou" })}>
                Fechou
              </button>
              <button
                type="button"
                className={`${OUTCOME_BUTTON} col-span-2 sm:col-span-1`}
                aria-pressed={panel === "perdeu"}
                onClick={() => toggle("perdeu")}
              >
                Não vai fechar
              </button>
            </div>

            {(panel === "respondeu" || panel === "visita") && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3">
                <p className="mb-2 text-sm font-medium text-slate-700">
                  {panel === "visita" ? "Que dia é a visita?" : "Quando chamar de novo?"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickDays.map(({ label, day }) => (
                    <button
                      key={label}
                      type="button"
                      className={OUTCOME_BUTTON}
                      onClick={() => onRegister({ outcome: panel, nextOn: day })}
                    >
                      {label}
                    </button>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="date"
                      min={today}
                      value={customDay}
                      onChange={(e) => setCustomDay(e.target.value)}
                      aria-label="Escolher outro dia"
                      className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-800 sm:text-sm"
                    />
                    <button
                      type="button"
                      disabled={!customDay || customDay < today}
                      className={OUTCOME_BUTTON}
                      onClick={() => onRegister({ outcome: panel, nextOn: customDay })}
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {panel === "perdeu" && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3">
                <p className="mb-2 text-sm font-medium text-slate-700">Qual foi o motivo?</p>
                <div className="flex flex-wrap gap-2">
                  {LOSS_REASONS.map((lossReason) => (
                    <button
                      key={lossReason}
                      type="button"
                      className={OUTCOME_BUTTON}
                      onClick={() => onRegister({ outcome: "perdeu", lossReason })}
                    >
                      {lossReason}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={OUTCOME_BUTTON}
                    onClick={() => onRegister({ outcome: "nao_chamar" })}
                  >
                    Pediu para não ser chamado
                  </button>
                </div>
              </div>
            )}
          </fieldset>
        </div>
      )}
    </li>
  );
}
