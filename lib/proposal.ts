import { parseMoney } from "./format";
import { calculateSimulation, isPropertyType, isRoofType, paramsFromProfile, pmt, type SimulationResult } from "./solar";
import type { Lead, Profile } from "./types";

export type ProposalResponse = "aceita" | "ajuste";

/** O que o cliente vê. É uma foto do momento: mudar o perfil depois não altera. */
export interface ProposalContent {
  client_name: string;
  city: string;
  state: string;
  intro: string;
  panels_count: number;
  panel_power_w: number;
  panel_brand: string;
  inverter: string;
  generation_kwh: number;
  price: number;
  /** 0 = sem opção parcelada. */
  installments: number;
  installment_value: number;
  payment_terms: string;
  deadline: string;
  warranties: string;
  included: string[];
  bill_before: number;
  bill_after: number;
  savings_year: number;
  payback_years: number | null;
  brand_color: string;
  logo_url: string | null;
  consultant_name: string;
}

export interface Proposal {
  id: string;
  lead_id: string;
  version: number;
  token: string;
  content: ProposalContent;
  valid_until: string;
  created_at: string;
  first_viewed_at: string | null;
  view_count: number;
  response: ProposalResponse | null;
  response_message: string;
  responded_at: string | null;
  canceled_at: string | null;
}

export interface PublicProposal {
  state: "valid" | "expired" | "canceled" | "replaced";
  content: ProposalContent | null;
  version: number;
  valid_until: string;
  created_at: string;
  response: ProposalResponse | null;
  company_name: string;
  whatsapp: string;
}

export const PROPOSAL_TOKEN = /^[0-9a-f]{64}$/;

/** O arquivo supabase/proposals.sql ainda não foi rodado neste banco. */
export function isProposalsMissing(code: string | undefined): boolean {
  return code === "PGRST205" || code === "PGRST202" || code === "42P01" || code === "42883";
}

export const DEFAULT_INCLUDED = [
  "Projeto elétrico e responsabilidade técnica",
  "Homologação na distribuidora",
  "Instalação completa e estrutura de fixação",
  "Aplicativo para acompanhar a geração",
];

// ------------------------------------------------------------ Formulário
/** Campos que o integrador edita (texto livre fica como texto até salvar). */
export interface ProposalForm {
  intro: string;
  panels_count: string;
  panel_power_w: string;
  panel_brand: string;
  inverter: string;
  price: string;
  installments: string;
  installment_value: string;
  payment_terms: string;
  deadline: string;
  warranties: string;
  included: string;
  valid_until: string;
}

function moneyText(value: number): string {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Refaz a conta de luz com as placas e o preço que o integrador definiu. */
export function simulateProposal(
  lead: Lead,
  profile: Profile,
  panelsCount?: number,
  panelPowerW?: number,
  price?: number
): SimulationResult {
  return calculateSimulation(
    {
      billValue: Number(lead.bill_value),
      propertyType: isPropertyType(lead.property_type) ? lead.property_type : "Residencial",
      roofType: isRoofType(lead.roof_type) ? lead.roof_type : "Cerâmico",
      state: lead.state,
      panelsCount,
      price,
    },
    { ...paramsFromProfile(profile), ...(panelPowerW ? { panelPowerW } : {}) }
  );
}

/** Parcela para o preço e o prazo digitados. "" se algum deles não fizer sentido. */
export function suggestInstallment(form: Pick<ProposalForm, "price" | "installments">, monthlyRate: number): string {
  const price = parseMoney(form.price);
  const periods = Number(form.installments);
  if (!(price > 0) || !Number.isInteger(periods) || periods < 1 || periods > 240) return "";
  return moneyText(pmt(price, monthlyRate, periods));
}

/** Primeira versão vem da simulação; as seguintes, da última proposta. */
export function initialForm(lead: Lead, profile: Profile, last: Proposal | null, validUntil: string): ProposalForm {
  if (last) {
    const c = last.content;
    return {
      intro: c.intro,
      panels_count: String(c.panels_count),
      panel_power_w: String(c.panel_power_w),
      panel_brand: c.panel_brand,
      inverter: c.inverter,
      price: moneyText(c.price),
      installments: c.installments ? String(c.installments) : "",
      installment_value: c.installments ? moneyText(c.installment_value) : "",
      payment_terms: c.payment_terms,
      deadline: c.deadline,
      warranties: c.warranties,
      included: c.included.join("\n"),
      valid_until: validUntil,
    };
  }
  const r = simulateProposal(lead, profile);
  return {
    intro: "",
    panels_count: String(r.panelsCount),
    panel_power_w: String(r.panelPowerW),
    panel_brand: "",
    inverter: "",
    price: moneyText(r.estimatedPrice),
    installments: String(r.installments),
    installment_value: moneyText(r.installmentValue),
    payment_terms: "",
    deadline: "",
    warranties: "",
    included: DEFAULT_INCLUDED.join("\n"),
    valid_until: validUntil,
  };
}

const line = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);

/** Confere o formulário e monta o conteúdo final. Devolve o erro em texto simples. */
export function buildContent(
  form: ProposalForm,
  lead: Lead,
  profile: Profile
): { content: ProposalContent; error: null } | { content: null; error: string } {
  const panels = Number(form.panels_count);
  const power = Number(form.panel_power_w);
  const price = parseMoney(form.price);
  const installments = form.installments.trim() ? Number(form.installments) : 0;
  const installmentValue = installments ? parseMoney(form.installment_value) : 0;
  const fail = (error: string) => ({ content: null, error }) as const;

  if (!Number.isInteger(panels) || panels < 1 || panels > 5000) return fail("Confira a quantidade de placas.");
  if (!Number.isFinite(power) || power < 100 || power > 1000) return fail("A potência da placa deve ficar entre 100 e 1000 W.");
  if (!Number.isFinite(price) || price < 500 || price > 50_000_000) return fail("Confira o preço à vista.");
  if (!Number.isInteger(installments) || installments < 0 || installments > 240) return fail("Confira o número de parcelas.");
  if (installments && !(installmentValue > 0)) return fail("Informe o valor da parcela ou deixe o número de parcelas vazio.");
  if (installments && installments * installmentValue < price * 0.5)
    return fail("O total das parcelas ficou bem abaixo do preço à vista. Confira os valores.");

  const r = simulateProposal(lead, profile, panels, power, price);
  const first = r.projection[0];
  const cents = (n: number) => Math.round(n * 100) / 100;

  return {
    error: null,
    content: {
      client_name: line(lead.name, 120),
      city: lead.city,
      state: lead.state,
      intro: form.intro.trim().slice(0, 1200),
      panels_count: panels,
      panel_power_w: power,
      panel_brand: line(form.panel_brand, 80),
      inverter: line(form.inverter, 120),
      generation_kwh: Math.round(r.monthlyGenerationKwh),
      price: cents(price),
      installments,
      installment_value: cents(installmentValue),
      payment_terms: form.payment_terms.trim().slice(0, 500),
      deadline: line(form.deadline, 160),
      warranties: form.warranties.trim().slice(0, 800),
      included: form.included
        .split("\n")
        .map((item) => line(item, 140))
        .filter(Boolean)
        .slice(0, 15),
      bill_before: cents(first.billBefore),
      bill_after: cents(first.billAfter),
      savings_year: r.startYear,
      payback_years: r.paybackYears === null ? null : Math.round(r.paybackYears * 10) / 10,
      brand_color: profile.primary_color,
      logo_url: profile.logo_url,
      consultant_name: profile.consultant_name,
    },
  };
}

// ---------------------------------------------------------------- Leitura
/** Nunca confia no formato do que veio do banco: completa o que faltar. */
export function readContent(raw: unknown): ProposalContent | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const logo = text(c.logo_url);
  return {
    client_name: text(c.client_name),
    city: text(c.city),
    state: text(c.state),
    intro: text(c.intro),
    panels_count: num(c.panels_count),
    panel_power_w: num(c.panel_power_w),
    panel_brand: text(c.panel_brand),
    inverter: text(c.inverter),
    generation_kwh: num(c.generation_kwh),
    price: num(c.price),
    installments: num(c.installments),
    installment_value: num(c.installment_value),
    payment_terms: text(c.payment_terms),
    deadline: text(c.deadline),
    warranties: text(c.warranties),
    included: Array.isArray(c.included) ? c.included.filter((i): i is string => typeof i === "string") : [],
    bill_before: num(c.bill_before),
    bill_after: num(c.bill_after),
    savings_year: num(c.savings_year),
    payback_years: c.payback_years == null ? null : num(c.payback_years),
    brand_color: text(c.brand_color),
    logo_url: /^https?:\/\//i.test(logo) ? logo : null,
    consultant_name: text(c.consultant_name),
  };
}

/** Situação em uma frase, para o integrador. */
export function proposalStatus(p: Proposal, today: string): { text: string; tone: "good" | "warn" | "neutral" } {
  if (p.response === "aceita") return { text: "Cliente aceitou", tone: "good" };
  if (p.response === "ajuste") return { text: "Cliente pediu ajuste", tone: "warn" };
  if (p.valid_until < today) return { text: "Venceu sem resposta", tone: "neutral" };
  if (p.first_viewed_at) return { text: p.view_count > 1 ? `Aberta ${p.view_count} vezes` : "Aberta 1 vez", tone: "neutral" };
  return { text: "Ainda não foi aberta", tone: "neutral" };
}
