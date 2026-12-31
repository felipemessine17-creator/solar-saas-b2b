"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Flame,
  Inbox,
  LoaderCircle,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  Share2,
  Send,
  Snowflake,
  StickyNote,
  Thermometer,
  Trash2,
  UserPlus,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { formatBRL, formatDateTime, formatNumber, formatPhoneBR, whatsappLink } from "@/lib/format";
import {
  LEAD_STATUSES,
  type Lead,
  type LeadNote,
  type LeadStatus,
  type LeadTemperature,
  type Profile,
} from "@/lib/types";
import { dayInBrazil } from "@/lib/follow-up";
import type { Proposal } from "@/lib/proposal";
import ProposalActions from "./ProposalActions";
import type { LeadPatch } from "./useLeads";

const TEMP_META: Record<LeadTemperature, { label: string; Icon: LucideIcon; badge: string; card: string }> = {
  quente: {
    label: "Quente",
    Icon: Flame,
    badge: "bg-red-50 text-red-700 ring-red-200",
    card: "border-l-red-500",
  },
  morno: {
    label: "Morno",
    Icon: Thermometer,
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    card: "border-l-amber-400",
  },
  frio: {
    label: "Frio",
    Icon: Snowflake,
    badge: "bg-sky-50 text-sky-700 ring-sky-200",
    card: "border-l-sky-400",
  },
};

function TempTag({ t }: { t: LeadTemperature }) {
  const { Icon, label } = TEMP_META[t];
  return (
    <span className="flex items-center gap-1">
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

const STATUS_STYLE: Record<LeadStatus, string> = {
  novo: "bg-slate-100 text-slate-700",
  em_contato: "bg-blue-50 text-blue-700",
  visita_agendada: "bg-violet-50 text-violet-700",
  fechado: "bg-emerald-50 text-emerald-700",
  perdido: "bg-rose-50 text-rose-700",
};

type TempFilter = "todos" | LeadTemperature;
type StatusFilter = "todos" | LeadStatus;

interface Props {
  profile: Profile;
  leads: Lead[];
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
  onUpdate: (id: string, patch: LeadPatch) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  proposals: ReadonlyMap<string, Proposal>;
  onOpenProposal: (leadId: string) => void;
  onAdd: () => void;
  onShare: () => void;
}

export default function LeadsCRM({
  profile,
  leads,
  refreshing,
  error,
  onRefresh,
  onUpdate,
  onDelete,
  proposals,
  onOpenProposal,
  onAdd,
  onShare,
}: Props) {
  const [tempFilter, setTempFilter] = useState<TempFilter>("todos");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => {
    const byStatus: Record<LeadStatus, number> = {
      novo: 0,
      em_contato: 0,
      visita_agendada: 0,
      fechado: 0,
      perdido: 0,
    };
    const c = { quente: 0, morno: 0, frio: 0, fechado: 0, pipeline: 0, byStatus, total: leads.length };
    for (const l of leads) {
      c[l.temperature] += 1;
      byStatus[l.status] += 1;
      if (l.status === "fechado") c.fechado += 1;
      if (l.status !== "fechado" && l.status !== "perdido") c.pipeline += Number(l.estimated_price ?? 0);
    }
    return c;
  }, [leads]);

  const conversao = counts.total ? Math.round((counts.fechado / counts.total) * 100) : 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (tempFilter !== "todos" && l.temperature !== tempFilter) return false;
      if (statusFilter !== "todos" && l.status !== statusFilter) return false;
      if (q) {
        const hay = `${l.name} ${l.city} ${l.state} ${l.whatsapp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, tempFilter, statusFilter, search]);

  function confirmDelete(id: string) {
    if (window.confirm("Excluir este cliente? Não dá para desfazer.")) void onDelete(id);
  }

  const statCard = "rounded-2xl bg-white p-2.5 md:p-4 shadow-sm ring-1 ring-slate-200 text-left transition";

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onAdd}
        className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
      >
        <UserPlus className="h-4 w-4" /> Cadastrar cliente
      </button>

      {leads.length > 0 && (
        <>
          {/* Resumo / filtros por temperatura */}
          <div className="grid grid-cols-4 gap-2 md:grid-cols-5 md:gap-3">
            <button
              onClick={() => setTempFilter("todos")}
              className={`${statCard} ${tempFilter === "todos" ? "ring-2 ring-slate-900" : "hover:ring-slate-300"}`}
            >
              <p className="text-xs font-medium text-slate-500">Todos</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{leads.length}</p>
            </button>
            {(Object.keys(TEMP_META) as LeadTemperature[]).map((t) => (
              <button
                key={t}
                onClick={() => setTempFilter(tempFilter === t ? "todos" : t)}
                className={`${statCard} ${tempFilter === t ? "ring-2 ring-slate-900" : "hover:ring-slate-300"}`}
              >
                <p className="text-xs font-medium text-slate-500">
                  <TempTag t={t} />
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{counts[t]}</p>
              </button>
            ))}
            <div className={`${statCard} col-span-4 md:col-span-1`}>
              <p className="text-xs font-medium text-slate-500">Em negociação</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{formatBRL(counts.pipeline)}</p>
              <p className="text-xs text-emerald-700">
                {counts.fechado === 1 ? "1 venda fechada" : `${counts.fechado} vendas fechadas`}
              </p>
            </div>
          </div>

          {/* Funil: etapas com contagem + conversão real */}
          <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-800">Seu funil</p>
              <p className="text-xs text-slate-500">
                Conversão{" "}
                <span className="font-semibold text-emerald-700">{conversao}%</span>
                {" · "}
                {counts.fechado} de {counts.total}
              </p>
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto px-0.5 py-1.5">
              {LEAD_STATUSES.map((s) => {
                const active = statusFilter === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => setStatusFilter(active ? "todos" : s.value)}
                    className={`min-w-[86px] shrink-0 rounded-xl px-3 py-2 text-left ring-1 ring-inset transition ${STATUS_STYLE[s.value]} ${
                      active ? "ring-2 ring-slate-900" : "ring-transparent hover:ring-slate-300"
                    }`}
                    aria-pressed={active}
                  >
                    <p className="text-xs font-medium">{s.label}</p>
                    <p className="mt-0.5 text-lg font-bold">{counts.byStatus[s.value]}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Barra de filtros */}
          <div className="flex flex-col gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, cidade ou telefone"
            aria-label="Buscar cliente"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-slate-400"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={tempFilter}
                onChange={(e) => setTempFilter(e.target.value as TempFilter)}
                aria-label="Filtrar por interesse"
                className="hidden flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none sm:block sm:flex-none"
              >
                <option value="todos">Quentes, mornos e frios</option>
                <option value="quente">Quente (≥ R$ 800)</option>
                <option value="morno">Morno (R$ 400–799)</option>
                <option value="frio">Frio (&lt; R$ 400)</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none sm:flex-none"
              >
                <option value="todos">Todas as etapas</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                onClick={onRefresh}
                disabled={refreshing}
                className="grid w-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                title="Atualizar lista"
                aria-label="Atualizar lista"
              >
                {refreshing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </>
      )}

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm ring-1 ring-slate-200">
          <Inbox className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-medium text-slate-700">
            {leads.length === 0 ? "Nenhum cliente ainda" : "Ninguém com esse filtro"}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {leads.length === 0
              ? "Envie o seu link. Quem fizer uma simulação aparece aqui."
              : "Mude a busca ou os filtros acima."}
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
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((lead) => (
            <LeadCard
              key={lead.id}
              lead={lead}
              profile={profile}
              onStatus={(status) => onUpdate(lead.id, { status })}
              onAddNote={(text) =>
                onUpdate(lead.id, {
                  notes: [...lead.notes, { text, created_at: new Date().toISOString() }],
                })
              }
              onDeleteNote={(index) => onUpdate(lead.id, { notes: lead.notes.filter((_, i) => i !== index) })}
              onDelete={() => confirmDelete(lead.id)}
              proposal={proposals.get(lead.id) ?? null}
              onOpenProposal={() => onOpenProposal(lead.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface CardProps {
  lead: Lead;
  profile: Profile;
  onStatus: (status: LeadStatus) => void;
  onAddNote: (text: string) => Promise<boolean>;
  onDeleteNote: (index: number) => void;
  onDelete: () => void;
  proposal: Proposal | null;
  onOpenProposal: () => void;
}

function LeadCard({ lead, profile, onStatus, onAddNote, onDeleteNote, onDelete, proposal, onOpenProposal }: CardProps) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const temp =
    proposal?.response === "aceita" && lead.status !== "fechado"
      ? { Icon: CheckCircle2, label: "Aceitou", badge: "bg-emerald-50 text-emerald-800 ring-emerald-200", card: "border-l-emerald-600" }
      : TEMP_META[lead.temperature];

  const firstName = lead.name.split(" ")[0];
  const consultant = profile.consultant_name || profile.company_name;
  const waText = `Olá, ${firstName}! Aqui é ${consultant}, da ${profile.company_name}. Vi a sua simulação de energia solar (conta de ${formatBRL(
    lead.bill_value,
  )}/mês)${
    lead.monthly_savings ? ` com economia estimada de ${formatBRL(Number(lead.monthly_savings))} por mês` : ""
  }. Posso te ajudar a montar a proposta definitiva?`;

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    const text = note.trim();
    if (!text) return;
    setSavingNote(true);
    const ok = await onAddNote(text.slice(0, 1000));
    setSavingNote(false);
    if (ok) setNote("");
  }

  return (
    <article
      className={`flex flex-col rounded-2xl border-l-4 bg-white p-4 shadow-sm ring-1 ring-slate-200 ${temp.card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-slate-900">{lead.name}</h3>
          <p className="text-sm text-slate-500">{formatPhoneBR(lead.whatsapp.replace(/^55(?=\d{10,11}$)/, ""))}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${temp.badge}`}>
          <temp.Icon className="h-3.5 w-3.5" />
          {temp.label}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Conta de luz</dt>
          <dd className="font-semibold text-slate-900">{formatBRL(lead.bill_value)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Sistema</dt>
          <dd className="flex items-center gap-1 font-semibold text-slate-900">
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            {lead.system_kwp ? `${formatNumber(Number(lead.system_kwp))} kWp` : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Investimento</dt>
          <dd className="font-medium text-slate-800">
            {lead.estimated_price ? formatBRL(Number(lead.estimated_price)) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Imóvel / telhado</dt>
          <dd className="truncate font-medium text-slate-800">
            {lead.property_type} · {lead.roof_type}
          </dd>
        </div>
      </dl>

      <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
        <MapPin className="h-3.5 w-3.5" />
        {lead.city || "Cidade não informada"}
        {lead.state ? `/${lead.state}` : ""} · {formatDateTime(lead.created_at)}
      </p>

      <div className="mt-4 flex gap-2">
        <select
          value={lead.status}
          onChange={(e) => onStatus(e.target.value as LeadStatus)}
          className={`flex-1 rounded-xl border-0 px-3 py-2 text-sm font-medium outline-none ring-1 ring-slate-200 ${STATUS_STYLE[lead.status]}`}
        >
          {LEAD_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <a
          href={whatsappLink(lead.whatsapp, waText)}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <MessageCircle className="h-4 w-4" />
          WhatsApp
        </a>
      </div>

      <ProposalActions proposal={proposal} today={dayInBrazil(new Date())} onOpen={onOpenProposal} />

      <button
        onClick={() => setOpen((o) => !o)}
        className="mt-1 flex min-h-11 items-center justify-between rounded-lg px-1 text-sm text-slate-600 hover:text-slate-900"
      >
        <span className="flex items-center gap-1.5">
          <StickyNote className="h-4 w-4" />
          Histórico e notas ({lead.notes.length})
        </span>
        <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-2 space-y-2 border-t border-slate-100 pt-3">
          {lead.notes.length === 0 && <p className="text-xs text-slate-500">Nenhuma nota ainda.</p>}
          <ul className="max-h-48 space-y-2 overflow-y-auto">
            {lead.notes.map((n: LeadNote, i: number) => (
              <li key={`${n.created_at}-${i}`} className="group rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-wrap text-slate-700">{n.text}</p>
                  <button
                    onClick={() => onDeleteNote(i)}
                    className="text-slate-300 opacity-0 transition group-hover:opacity-100 hover:text-red-500"
                    title="Remover nota"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(n.created_at)}</p>
              </li>
            ))}
          </ul>
          <form onSubmit={submitNote} className="flex gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: Ligou, pediu visita sábado"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-400"
            />
            <button
              type="submit"
              disabled={savingNote || !note.trim()}
              className="grid w-10 place-items-center rounded-xl bg-slate-900 text-white disabled:opacity-40"
              title="Adicionar nota"
            >
              {savingNote ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
          <button onClick={onDelete} className="flex items-center gap-1 pt-1 text-xs text-slate-500 hover:text-red-600">
            <Trash2 className="h-3.5 w-3.5" /> Excluir cliente
          </button>
        </div>
      )}
    </article>
  );
}
