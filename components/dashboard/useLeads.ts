"use client";

import { friendlyError } from "@/lib/errors";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isProposalsMissing, readContent, type Proposal, type ProposalContent } from "@/lib/proposal";
import type { Lead } from "@/lib/types";

export type LeadPatch = Partial<Pick<Lead, "status" | "notes">>;

function normalizeLead(raw: Lead): Lead {
  return { ...raw, bill_value: Number(raw.bill_value), notes: Array.isArray(raw.notes) ? raw.notes : [] };
}

const PROPOSAL_FIELDS =
  "id, lead_id, version, token, content, valid_until, created_at, first_viewed_at, view_count, response, response_message, responded_at, canceled_at";

function normalizeProposal(raw: Proposal): Proposal | null {
  const content = readContent(raw.content);
  return content ? { ...raw, content } : null;
}

/** Lista de leads única para todas as abas do painel. */
export function useLeads(profileId: string, initialLeads: Lead[]) {
  const supabase = useMemo(() => createClient(), []);
  const [leads, setLeads] = useState<Lead[]>(() => initialLeads.map(normalizeLead));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Proposta em vigor de cada lead (só a versão mais nova). */
  const [proposals, setProposals] = useState<ReadonlyMap<string, Proposal>>(new Map());
  // Conta as gravações para uma atualização antiga não desfazer algo recém-salvo
  const writes = useRef({ pending: 0, version: 0 });

  // Falha aqui nunca atrapalha os leads: sem a tabela, o painel segue sem propostas
  const loadProposals = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("proposals")
      .select(PROPOSAL_FIELDS)
      .eq("profile_id", profileId)
      .is("canceled_at", null)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (err) {
      if (!isProposalsMissing(err.code)) console.error("[propostas] erro ao carregar:", err.message);
      return;
    }
    const byLead = new Map<string, Proposal>();
    for (const raw of (data ?? []) as unknown as Proposal[]) {
      const proposal = normalizeProposal(raw);
      if (proposal && !byLead.has(proposal.lead_id)) byLead.set(proposal.lead_id, proposal);
    }
    setProposals(byLead);
  }, [supabase, profileId]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  /** Salva uma nova versão. O link da versão anterior deixa de valer. */
  async function createProposal(
    leadId: string,
    content: ProposalContent,
    validUntil: string
  ): Promise<{ proposal: Proposal; error: null } | { proposal: null; error: string }> {
    const { data, error: err } = await supabase
      .rpc("create_proposal", { p_lead_id: leadId, p_content: content, p_valid_until: validUntil })
      .single();
    if (err) {
      return {
        proposal: null,
        // Falta rodar supabase/proposals.sql
        error: isProposalsMissing(err.code)
          ? "As propostas por link ainda não estão ativas nesta conta. Fale com o suporte."
          : friendlyError(err),
      };
    }
    const proposal = normalizeProposal(data as unknown as Proposal);
    if (!proposal) return { proposal: null, error: "A proposta foi salva, mas não pôde ser lida. Atualize a página." };
    setProposals((current) => new Map(current).set(leadId, proposal));
    // Quem já tem proposta não é mais "Novo"
    if (leads.find((l) => l.id === leadId)?.status === "novo") void updateLead(leadId, { status: "em_contato" });
    return { proposal, error: null };
  }

  const refresh = useCallback(async () => {
    void loadProposals();
    if (writes.current.pending > 0) return;
    const version = writes.current.version;
    setRefreshing(true);
    const { data, error: err } = await supabase
      .from("leads")
      .select("*")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(1000);
    setRefreshing(false);

    if (err) {
      setError(friendlyError(err, "atualizar a lista"));
      return;
    }
    setError(null);
    if (version === writes.current.version) setLeads(((data ?? []) as Lead[]).map(normalizeLead));
  }, [supabase, profileId, loadProposals]);

  // Voltou do WhatsApp para o painel: busca os leads novos
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  async function updateLead(id: string, patch: LeadPatch): Promise<boolean> {
    const before = leads.find((l) => l.id === id);
    if (!before) return false;

    writes.current.pending += 1;
    writes.current.version += 1;
    setError(null);
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch, updated_at: new Date().toISOString() } : l)));

    const { data, error: err } = await supabase.from("leads").update(patch).eq("id", id).select("id");
    writes.current.pending -= 1;

    if (err) {
      setLeads((ls) => ls.map((l) => (l.id === id ? before : l)));
      setError(friendlyError(err));
      return false;
    }
    if (data.length === 0) {
      setLeads((ls) => ls.filter((l) => l.id !== id));
      setError(`${before.name} já tinha sido excluído em outra tela.`);
      return false;
    }
    return true;
  }

  async function deleteLead(id: string): Promise<void> {
    const before = leads;
    writes.current.pending += 1;
    writes.current.version += 1;
    setLeads((ls) => ls.filter((l) => l.id !== id));

    const { error: err } = await supabase.from("leads").delete().eq("id", id);
    writes.current.pending -= 1;

    if (err) {
      setLeads(before);
      setError(friendlyError(err, "excluir"));
    }
  }

  /** Cliente que a rota /api/leads/manual acabou de gravar. */
  function addLead(lead: Lead) {
    writes.current.version += 1;
    setLeads((ls) => [normalizeLead(lead), ...ls.filter((l) => l.id !== lead.id)]);
  }

  return { leads, addLead, proposals, createProposal, refreshing, error, refresh, updateLead, deleteLead };
}
