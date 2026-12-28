import { formatBRL } from "./format";
import type { Proposal } from "./proposal";
import type { ContactOutcome, Lead, LeadNote, LeadStatus, LeadTemperature } from "./types";

/**
 * Regras da tela "Chamar hoje". Funções puras: não acessam o banco nem a IA.
 *
 * Cada contato fica registrado no próprio histórico do lead (leads.notes), com
 * o resultado e o próximo dia de chamar. Por isso não exige mudança no banco.
 */

// ---------------------------------------------------------------- Ajustes
/** Dias até chamar de novo depois da 1ª, 2ª e 3ª tentativa sem resposta. */
export const RETRY_DAYS = [2, 3, 7] as const;
/** A partir desta quantidade de tentativas sem resposta, sugerimos encerrar. */
export const MAX_ATTEMPTS = 4;
const LATE_RETRY_DAYS = 15;
/** Lead movido no CRM sem contato registrado: dias parado até entrar na lista. */
const IDLE_DAYS = { em_contato: 2, visita_agendada: 3 } as const;
/** Proposta sem resposta: dias depois de aberta e depois de enviada. */
const PROPOSAL_DAYS = { opened: 1, unopened: 2, beforeExpiry: 2 } as const;

export const LOSS_REASONS = [
  "Achou caro",
  "Fechou com outra empresa",
  "Crédito não aprovado",
  "Desistiu ou adiou",
  "Não respondeu",
] as const;

// ------------------------------------------------------------------ Datas
/** Dia no horário de Brasília, no formato AAAA-MM-DD. */
export function dayInBrazil(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Domingo vira segunda-feira. */
export function skipSunday(day: string): string {
  return new Date(`${day}T12:00:00Z`).getUTCDay() === 0 ? addDays(day, 1) : day;
}

/** "28/12" */
export function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

// -------------------------------------------------------------- Histórico
function contactsOf(lead: Lead): LeadNote[] {
  return lead.notes
    .filter((n) => n.kind === "contato")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** O cliente pediu para não ser chamado: nunca mais entra na lista. */
export function hasOptedOut(lead: Lead): boolean {
  return lead.notes.some((n) => n.outcome === "nao_chamar");
}

/** Tentativas seguidas sem resposta, contando da última para trás. */
export function unansweredAttempts(lead: Lead): number {
  let count = 0;
  for (const note of contactsOf(lead).reverse()) {
    if (note.outcome !== "sem_resposta") break;
    count += 1;
  }
  return count;
}

export function contactedToday(lead: Lead, today: string): boolean {
  return contactsOf(lead).some((n) => dayInBrazil(new Date(n.created_at)) === today);
}

// ---------------------------------------------------------- Quem chamar
export type FollowUpKind =
  | "aceitou"
  | "ajuste"
  | "novo"
  | "retorno"
  | "visita"
  | "abriu"
  | "nao_abriu"
  | "vencendo"
  | "tentativa"
  | "retomar";

export interface FollowUp {
  lead: Lead;
  kind: FollowUpKind;
  /** Dia em que o contato deve acontecer (AAAA-MM-DD). */
  dueOn: string;
  lateDays: number;
  attempts: number;
  reason: string;
  message: string;
  /** Recado que o cliente deixou ao pedir ajuste. */
  clientNote: string;
}

const KIND_ORDER: Record<FollowUpKind, number> = {
  aceitou: 0,
  ajuste: 1,
  retorno: 2,
  visita: 2,
  vencendo: 3,
  abriu: 3,
  novo: 4,
  nao_abriu: 5,
  tentativa: 6,
  retomar: 6,
};
const TEMP_ORDER: Record<LeadTemperature, number> = { quente: 0, morno: 1, frio: 2 };

export interface Sender {
  company_name: string;
  consultant_name: string;
}

function daysAgo(n: number): string {
  if (n <= 0) return "hoje";
  return n === 1 ? "ontem" : `há ${n} dias`;
}

/**
 * O que a proposta em aberto pede, se pedir algo. Só vale o que aconteceu
 * DEPOIS do último contato: quem já foi chamado segue a data combinada.
 */
function proposalFollowUp(
  proposal: Proposal,
  lastContact: string,
  today: string
): Pick<FollowUp, "kind" | "dueOn" | "reason"> | null {
  const dayOf = (iso: string) => dayInBrazil(new Date(iso));
  const isNew = (iso: string | null): iso is string => iso !== null && Date.parse(iso) > Date.parse(lastContact || "1970-01-01");

  if (proposal.response) {
    if (!isNew(proposal.responded_at)) return null;
    const dueOn = dayOf(proposal.responded_at);
    return proposal.response === "aceita"
      ? { kind: "aceitou", dueOn, reason: "Aceitou a proposta! Combine os próximos passos" }
      : { kind: "ajuste", dueOn, reason: "Pediu um ajuste na proposta" };
  }
  if (proposal.valid_until < today) return null;

  const opened = isNew(proposal.first_viewed_at);
  if (!opened && !isNew(proposal.created_at)) return null;

  const expiring = addDays(proposal.valid_until, -PROPOSAL_DAYS.beforeExpiry);
  const waiting = opened
    ? skipSunday(addDays(dayOf(proposal.first_viewed_at!), PROPOSAL_DAYS.opened))
    : skipSunday(addDays(dayOf(proposal.created_at), PROPOSAL_DAYS.unopened));

  if (expiring < waiting) {
    return { kind: "vencendo", dueOn: expiring, reason: `A proposta vence em ${shortDay(proposal.valid_until)}, sem resposta` };
  }
  return opened
    ? { kind: "abriu", dueOn: waiting, reason: "Abriu a proposta e ainda não respondeu" }
    : { kind: "nao_abriu", dueOn: waiting, reason: "Ainda não abriu a proposta" };
}

export function getFollowUp(lead: Lead, sender: Sender, now: Date, proposal?: Proposal): FollowUp | null {
  if (lead.status === "fechado" || hasOptedOut(lead)) return null;

  const today = dayInBrazil(now);
  const last = contactsOf(lead).at(-1);
  const fromProposal = proposal ? proposalFollowUp(proposal, last?.created_at ?? "", today) : null;
  // Dado como perdido, mas o cliente respondeu à proposta depois: volta para a lista
  if (lead.status === "perdido" && fromProposal?.kind !== "aceitou" && fromProposal?.kind !== "ajuste") return null;

  const attempts = unansweredAttempts(lead);

  let kind: FollowUpKind;
  let dueOn: string;

  if (last) {
    dueOn = last.next_on ?? skipSunday(addDays(dayInBrazil(new Date(last.created_at)), RETRY_DAYS[0]));
    kind = lead.status === "visita_agendada" ? "visita" : attempts > 0 ? "tentativa" : "retorno";
  } else if (lead.status === "novo") {
    dueOn = dayInBrazil(new Date(lead.created_at));
    kind = "novo";
  } else {
    const idle = lead.status === "visita_agendada" ? IDLE_DAYS.visita_agendada : IDLE_DAYS.em_contato;
    dueOn = addDays(dayInBrazil(new Date(lead.updated_at)), idle);
    kind = lead.status === "visita_agendada" ? "visita" : "retomar";
  }

  // Simulou de novo depois do último contato: voltou a ter interesse
  const again = lead.notes.filter((n) => n.kind === "simulacao").at(-1);
  const returned = again && lead.status !== "visita_agendada" && again.created_at > (last?.created_at ?? "");
  if (returned) {
    kind = "novo";
    dueOn = dayInBrazil(new Date(again.created_at));
  }

  if (fromProposal) ({ kind, dueOn } = fromProposal);

  const lateDays = Math.max(0, daysBetween(dueOn, today));
  const hasVisitDate = kind === "visita" && last?.outcome === "visita";
  const late = lateDays > 0 ? ` (era para ${shortDay(dueOn)})` : "";

  let reason = fromProposal?.reason ?? "";
  switch (kind) {
    case "novo":
      reason = returned ? `Simulou de novo ${daysAgo(lateDays)}` : `Simulou ${daysAgo(lateDays)} e ainda não foi chamado`;
      break;
    case "retorno":
      reason = `Você marcou de chamar de novo${late}`;
      break;
    case "visita":
      reason = !hasVisitDate
        ? "Visita agendada, mas sem data anotada"
        : lateDays > 0
          ? `A visita era ${shortDay(dueOn)}. Como ficou?`
          : "Visita marcada para hoje";
      break;
    case "tentativa":
      reason = attempts === 1 ? "Não respondeu a 1ª mensagem" : `Não respondeu ${attempts} mensagens`;
      break;
    case "retomar":
      reason = `Parado desde ${shortDay(dayInBrazil(new Date(lead.updated_at)))}, sem contato registrado`;
  }

  return {
    lead,
    kind,
    dueOn,
    lateDays,
    attempts,
    reason,
    message: buildMessage(lead, sender, kind, attempts, hasVisitDate, lateDays),
    clientNote: kind === "ajuste" ? (proposal?.response_message ?? "") : "",
  };
}

export interface CallList {
  due: FollowUp[];
  upcoming: FollowUp[];
}

/** Separa quem chamar hoje (inclui atrasados) e quem fica para os próximos dias. */
export function buildCallList(
  leads: Lead[],
  sender: Sender,
  now: Date,
  proposals: ReadonlyMap<string, Proposal> = new Map()
): CallList {
  const today = dayInBrazil(now);
  const due: FollowUp[] = [];
  const upcoming: FollowUp[] = [];

  for (const lead of leads) {
    const item = getFollowUp(lead, sender, now, proposals.get(lead.id));
    if (item) (item.dueOn <= today ? due : upcoming).push(item);
  }

  due.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      TEMP_ORDER[a.lead.temperature] - TEMP_ORDER[b.lead.temperature] ||
      Number(b.lead.estimated_price ?? 0) - Number(a.lead.estimated_price ?? 0) ||
      a.dueOn.localeCompare(b.dueOn)
  );
  upcoming.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  return { due, upcoming };
}

// -------------------------------------------------------------- Mensagens
/** "João Silva" vira "João"; "Dona Lúcia Reis" vira "Dona Lúcia". */
export function greetingName(fullName: string): string {
  const [first = "", second] = fullName.trim().split(/\s+/);
  const isTitle = /^(dona|seu|sr|sra|srta|dr|dra|senhor|senhora)\.?$/i.test(first);
  return isTitle && second ? `${first} ${second}` : first;
}

function buildMessage(
  lead: Lead,
  sender: Sender,
  kind: FollowUpKind,
  attempts: number,
  hasVisitDate: boolean,
  lateDays: number
): string {
  const name = greetingName(lead.name);
  const who = sender.consultant_name
    ? `${sender.consultant_name}, da ${sender.company_name}`
    : `a equipe da ${sender.company_name}`;
  const hello = `Oi, ${name}! Aqui é ${who}.`;
  const savings = Number(lead.monthly_savings ?? 0);
  const estimate = savings > 0 ? ` A estimativa inicial foi de ${formatBRL(savings)} de economia por mês.` : "";

  switch (kind) {
    case "aceitou":
      return `${hello} Recebi o seu aceite da proposta, obrigado pela confiança! Podemos combinar os próximos passos?`;
    case "ajuste":
      return `${hello} Vi que você pediu um ajuste na proposta. Me conta melhor o que você gostaria de mudar?`;
    case "abriu":
      return `${hello} Conseguiu olhar a proposta de energia solar? Se algum ponto não ficou claro, me conta que eu te explico.`;
    case "nao_abriu":
      return `${hello} Te enviei a proposta de energia solar. Conseguiu abrir o link? Se preferir, te explico por aqui mesmo.`;
    case "vencendo":
      return `${hello} A sua proposta de energia solar está perto do fim da validade. Quer conversar sobre ela ou prefere que eu prepare uma nova mais para a frente?`;
    case "novo":
      return `${hello} Vi a simulação de energia solar que você fez, com conta de ${formatBRL(
        lead.bill_value
      )} por mês.${estimate} Quer que eu te explique como chegamos nesse número?`;
    case "visita":
      if (!hasVisitDate) return `${hello} Podemos confirmar o melhor dia e horário para a visita técnica?`;
      return lateDays > 0
        ? `${hello} Ficou alguma dúvida depois da visita técnica? Posso te ajudar com o próximo passo.`
        : `${hello} Passando para confirmar a nossa visita técnica de hoje. Está tudo certo para você?`;
    case "tentativa":
      if (attempts >= MAX_ATTEMPTS - 1)
        return `${hello} Não quero incomodar, então esta é a minha última mensagem por enquanto. Se quiser retomar a conversa sobre energia solar, é só me responder aqui.`;
      if (attempts === 2)
        return `${hello} Muita gente fica em dúvida sobre financiamento, telhado ou prazo de instalação. Tem algum desses pontos que eu possa te esclarecer?`;
      return `${hello} Conseguiu ver a minha mensagem sobre a sua simulação de energia solar?${estimate} Se tiver alguma dúvida, me conta por aqui.`;
    default:
      return `${hello} Queria retomar a nossa conversa sobre energia solar. Ficou alguma dúvida que eu possa resolver?`;
  }
}

// -------------------------------------------------------------- Registro
export interface OutcomeInput {
  outcome: ContactOutcome;
  /** Dia escolhido para o retorno ou para a visita (AAAA-MM-DD). */
  nextOn?: string;
  lossReason?: string;
}

/** Transforma o resultado do contato em nova situação + histórico do lead. */
export function applyOutcome(
  lead: Lead,
  input: OutcomeInput,
  now: Date
): { status: LeadStatus; notes: LeadNote[]; summary: string } {
  const today = dayInBrazil(now);
  const name = greetingName(lead.name);

  let status: LeadStatus = lead.status;
  let nextOn: string | undefined;
  let text: string;
  let summary: string;

  switch (input.outcome) {
    case "sem_resposta": {
      const wait = RETRY_DAYS[unansweredAttempts(lead)] ?? LATE_RETRY_DAYS;
      nextOn = skipSunday(addDays(today, wait));
      if (status === "novo") status = "em_contato";
      text = `Contato: não respondeu. Chamar de novo em ${shortDay(nextOn)}.`;
      summary = `${name} volta para a lista em ${shortDay(nextOn)}.`;
      break;
    }
    case "respondeu":
      nextOn = input.nextOn ?? skipSunday(addDays(today, RETRY_DAYS[0]));
      status = "em_contato";
      text = `Contato: respondeu. Chamar de novo em ${shortDay(nextOn)}.`;
      summary = `${name} volta para a lista em ${shortDay(nextOn)}.`;
      break;
    case "visita":
      nextOn = input.nextOn ?? today;
      status = "visita_agendada";
      text = `Contato: visita técnica marcada para ${shortDay(nextOn)}.`;
      summary = `Visita de ${name} marcada para ${shortDay(nextOn)}.`;
      break;
    case "fechou":
      status = "fechado";
      text = "Contato: fechou a venda.";
      summary = `Venda fechada com ${name}!`;
      break;
    case "perdeu":
      status = "perdido";
      text = `Contato: não vai fechar. Motivo: ${input.lossReason ?? "não informado"}.`;
      summary = `${name} saiu da lista.`;
      break;
    case "nao_chamar":
      status = "perdido";
      text = "Contato: pediu para não ser chamado.";
      summary = `${name} não vai mais aparecer na lista.`;
      break;
  }

  const note: LeadNote = { text, created_at: now.toISOString(), kind: "contato", outcome: input.outcome };
  if (nextOn) note.next_on = nextOn;
  return { status, notes: [...lead.notes, note], summary };
}
