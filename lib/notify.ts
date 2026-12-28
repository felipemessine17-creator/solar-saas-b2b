import { isEmailConfigured, sendEmail } from "./email";
import { getFollowUp } from "./follow-up";
import { formatBRL, formatNumber, formatPhoneBR, whatsappLink } from "./format";
import type { Proposal } from "./proposal";
import { rateLimit } from "./rate-limit";
import { createAdminClient } from "./supabase/admin";
import type { Lead, Profile } from "./types";

/** Limite por empresa, para um abuso no formulário público não virar uma chuva de e-mails. */
const MAX_PER_DAY = 40;
const DAY_MS = 24 * 60 * 60_000;

type Event = "novo" | "voltou" | "aceitou" | "ajuste";

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

function headline(event: Event, lead: Lead): { subject: string; title: string } {
  const name = oneLine(lead.name);
  const bill = formatBRL(Number(lead.bill_value));
  switch (event) {
    case "novo":
      return { subject: `Cliente novo: ${name}, conta de ${bill}`, title: `${name} acabou de simular` };
    case "voltou":
      return { subject: `${name} simulou de novo`, title: `${name} voltou e simulou de novo` };
    case "aceitou":
      return { subject: `${name} aceitou a proposta`, title: `${name} aceitou a sua proposta` };
    case "ajuste":
      return { subject: `${name} pediu um ajuste na proposta`, title: `${name} pediu um ajuste na proposta` };
  }
}

/** Monta o e-mail. Separado do envio para poder ser testado. */
export function buildNotice(event: Event, lead: Lead, profile: Profile, proposal: Proposal | null, siteUrl: string) {
  const { subject, title } = headline(event, lead);
  const phone = lead.whatsapp.replace(/^55(?=\d{10,11}$)/, "");
  const price = proposal?.content.price ?? lead.estimated_price;
  const facts: [string, string][] = [
    ["WhatsApp", formatPhoneBR(phone)],
    ["Cidade", `${lead.city}/${lead.state}`],
    ["Conta de luz", `${formatBRL(Number(lead.bill_value))} por mês`],
  ];
  if (price) facts.push(["Valor do sistema", formatBRL(Number(price))]);
  if (!proposal && lead.system_kwp) {
    facts.push(["Sistema", `${lead.panels_count} placas, ${formatNumber(Number(lead.system_kwp))} kWp`]);
  }
  const note = event === "ajuste" ? (proposal?.response_message ?? "").trim() : "";

  // A mesma mensagem pronta da tela Hoje
  const message = getFollowUp(
    { ...lead, bill_value: Number(lead.bill_value), notes: lead.notes ?? [] },
    profile,
    new Date(),
    proposal ?? undefined,
  )?.message;
  const whatsapp = whatsappLink(lead.whatsapp, message);
  const panel = siteUrl ? `${siteUrl}/dashboard` : "";

  const text = [
    title,
    "",
    ...facts.map(([k, v]) => `${k}: ${v}`),
    ...(note ? ["", `Recado do cliente: ${note}`] : []),
    "",
    `Chamar no WhatsApp: ${whatsapp}`,
    ...(panel ? [`Abrir o Helivo: ${panel}`] : []),
  ].join("\n");

  const cell = "padding:7px 0;border-bottom:1px solid #e2e8f0;font-size:16px;";
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="display:none;max-height:0;overflow:hidden">A mensagem de WhatsApp já está pronta.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px"><tr><td style="padding:28px 24px">
<h1 style="margin:0 0 16px;font-size:23px;line-height:1.3">${escapeHtml(title)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${facts
    .map(
      ([k, v]) =>
        `<tr><td style="${cell}color:#475569">${k}</td><td align="right" style="${cell}font-weight:bold">${escapeHtml(v)}</td></tr>`,
    )
    .join("")}</table>
${note ? `<p style="margin:18px 0 0;padding:14px;background:#fffbeb;border-radius:10px;font-size:16px;line-height:1.5"><strong>Recado do cliente:</strong><br>${escapeHtml(note).replace(/\n/g, "<br>")}</p>` : ""}
<a href="${escapeHtml(whatsapp)}" style="display:block;margin-top:22px;padding:15px;background:#047857;border-radius:12px;color:#ffffff;font-size:17px;font-weight:bold;text-align:center;text-decoration:none">Chamar no WhatsApp</a>
${panel ? `<a href="${escapeHtml(panel)}" style="display:block;margin-top:10px;padding:14px;border:1px solid #cbd5e1;border-radius:12px;color:#0f172a;font-size:16px;font-weight:bold;text-align:center;text-decoration:none">Abrir o Helivo</a>` : ""}
</td></tr></table>
<p style="margin:16px 0 0;font-size:13px;color:#475569">Você recebeu este aviso porque tem uma conta no Helivo.</p>
</td></tr></table></body></html>`;

  return { subject: subject.slice(0, 150), html, text };
}

/** Avisa a empresa. Nunca lança erro: o aviso não pode atrapalhar o cliente. */
async function notify(event: Event, lead: Lead, proposal: Proposal | null, key: string): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!admin) return;
    if (!rateLimit(`aviso:${lead.profile_id}`, MAX_PER_DAY, DAY_MS)) {
      console.warn("[aviso] limite do dia atingido:", lead.profile_id);
      return;
    }
    const [{ data: profile }, { data: account }] = await Promise.all([
      admin.from("profiles").select("*").eq("id", lead.profile_id).maybeSingle(),
      admin.auth.admin.getUserById(lead.profile_id),
    ]);
    const to = account?.user?.email;
    if (!profile || !to) return;

    // Só o endereço configurado: o do pedido pode ser forjado
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
    await sendEmail({ to, key, ...buildNotice(event, lead, profile as Profile, proposal, siteUrl) });
  } catch (error) {
    console.error("[aviso]", error instanceof Error ? error.message : error);
  }
}

export async function notifyLead(lead: Lead, event: "novo" | "voltou"): Promise<void> {
  if (!isEmailConfigured()) return;
  await notify(event, lead, null, event === "novo" ? `lead-${lead.id}` : `lead-${lead.id}-${lead.updated_at}`);
}

/** Chamado depois que o cliente respondeu à proposta deste link. */
export async function notifyProposalResponse(token: string): Promise<void> {
  if (!isEmailConfigured()) return;
  const admin = createAdminClient();
  if (!admin) return;
  const { data, error } = await admin.from("proposals").select("*").eq("token", token).maybeSingle();
  const proposal = data as Proposal | null;
  if (error || !proposal?.response) {
    if (error) console.error("[aviso] proposta:", error.message);
    return;
  }
  const { data: lead } = await admin.from("leads").select("*").eq("id", proposal.lead_id).maybeSingle();
  if (!lead) return;
  const event = proposal.response === "aceita" ? "aceitou" : "ajuste";
  await notify(event, lead as Lead, proposal, `proposta-${proposal.id}-${event}-${proposal.responded_at}`);
}
