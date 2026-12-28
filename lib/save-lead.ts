import type { SupabaseClient } from "@supabase/supabase-js";
import { formatBRL } from "./format";
import type { Lead, LeadNote } from "./types";

export type NewLead = Pick<Lead, "profile_id" | "name" | "whatsapp" | "bill_value" | "city" | "state"> &
  Record<string, unknown>;

/** novo: primeiro contato. voltou: simulou de novo depois de um tempo. null: só ajustou a mesma simulação. */
export type SavedEvent = "novo" | "voltou" | null;

type Saved = { data: Lead; event: SavedEvent; error: null } | { data: null; event?: null; error: { message: string } };

const queue = new Map<string, Promise<void>>();

/**
 * Grava o cliente sem repetir: mesmo WhatsApp na mesma empresa atualiza o cadastro.
 * - Venda já fechada fica como está, e a nova simulação vira outro cadastro.
 * - Quem tinha sido dado como perdido volta para "Novo".
 * - A simulação anterior fica anotada no histórico.
 *
 * keepName: na simulação pública, o nome que o integrador já conhece não muda.
 */
export async function saveLead(db: SupabaseClient, lead: NewLead, keepName: boolean): Promise<Saved> {
  // Dois envios juntos do mesmo número entram em fila: o segundo já encontra o primeiro
  const key = `${lead.profile_id}:${lead.whatsapp}`;
  const turn = (queue.get(key) ?? Promise.resolve()).then(() => save(db, lead, keepName));
  const settled = turn.then(
    () => undefined,
    () => undefined
  );
  queue.set(key, settled);
  void settled.then(() => queue.get(key) === settled && queue.delete(key));
  return turn;
}

async function save(db: SupabaseClient, lead: NewLead, keepName: boolean): Promise<Saved> {
  const { data: found, error: findError } = await db
    .from("leads")
    .select("*")
    .eq("profile_id", lead.profile_id)
    .in("whatsapp", [lead.whatsapp, `55${lead.whatsapp}`])
    .neq("status", "fechado")
    .order("created_at", { ascending: false })
    .limit(1);
  if (findError) return { data: null, error: findError };

  const old = (found as Lead[] | null)?.[0];
  if (!old) {
    const { data, error } = await db.from("leads").insert(lead).select("*").single();
    return error ? { data: null, error } : { data: data as Lead, event: "novo", error: null };
  }

  const notes = Array.isArray(old.notes) ? old.notes : [];
  const last = notes.at(-1);
  const note: LeadNote = {
    kind: "simulacao",
    text: `Nova simulação: conta de ${formatBRL(Number(lead.bill_value))} em ${lead.city}/${lead.state}. Antes: ${formatBRL(
      Number(old.bill_value)
    )} em ${old.city}/${old.state}.`,
    created_at: new Date().toISOString(),
  };
  // Várias tentativas seguidas contam como uma só no histórico
  const recent = last?.kind === "simulacao" && Date.now() - Date.parse(last.created_at) < 60 * 60_000;
  const firstTry = notes.length === 0 && Date.now() - Date.parse(old.created_at) < 60 * 60_000;

  const { profile_id: _owner, name, ...numbers } = lead;
  const patch = {
    ...numbers,
    ...(keepName ? {} : { name }),
    status: old.status === "perdido" ? "novo" : old.status,
    notes: firstTry ? notes : [...(recent ? notes.slice(0, -1) : notes), note],
  };
  const { data, error } = await db.from("leads").update(patch).eq("id", old.id).select("*").single();
  const event = firstTry || recent ? null : "voltou";
  return error ? { data: null, error } : { data: data as Lead, event, error: null };
}
