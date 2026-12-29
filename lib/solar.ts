import type { LeadTemperature, PublicProfile } from "./types";

export const PROPERTY_TYPES = ["Residencial", "Comercial", "Rural", "Industrial"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const ROOF_TYPES = ["Cerâmico", "Fibrocimento", "Metálico", "Laje", "Solo"] as const;
export type RoofType = (typeof ROOF_TYPES)[number];

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

/**
 * Premissas gerais. Ajuste aqui se quiser outro comportamento.
 * - co2TonsPerMWh: fator médio de emissão do grid brasileiro (SIN). Varia
 *   ano a ano conforme a matriz; confira o valor oficial mais recente do MCTI.
 * - treeKgCo2PerYear: absorção média aproximada de uma árvore por ano.
 * - connectionLeadDays: prazo entre a simulação e o sistema ligado. Define o
 *   primeiro ano da conta (quem simula em dezembro só liga no ano seguinte).
 */
export const ASSUMPTIONS = {
  tariffIncreasePerYear: 0.06,
  degradationPerYear: 0.005,
  years: 25,
  co2TonsPerMWh: 0.0426,
  treeKgCo2PerYear: 22,
  connectionLeadDays: 60,
} as const;

/**
 * Parte do Fio B cobrada sobre a energia compensada, para quem pediu conexão
 * depois de 07/01/2023 (Lei 14.300/2022, art. 27).
 * De 2029 em diante a regra ainda será definida: 100% é uma PREMISSA nossa.
 */
const FIO_B_BY_YEAR: Record<number, number> = { 2026: 0.6, 2027: 0.75, 2028: 0.9 };
export const FIO_B_UNDEFINED_FROM = 2029;

export function fioBPercent(year: number): number {
  if (year >= FIO_B_UNDEFINED_FROM) return 1;
  return FIO_B_BY_YEAR[year] ?? FIO_B_BY_YEAR[2026];
}

/**
 * Peso do Fio B na tarifa residencial (TUSD + TE, sem impostos), por estado.
 * Referência: dados da ANEEL de 07/01/2025 publicados pelo Canal Solar. Em estado
 * com mais de uma distribuidora o valor é aproximado. Revise uma vez por ano.
 */
const FIO_B_SHARE_BY_UF: Partial<Record<(typeof UFS)[number], number>> = {
  BA: 0.39, // Neoenergia Coelba
  GO: 0.36, // Equatorial GO
  MG: 0.31, // Cemig-D
  MS: 0.36, // Energisa MS
  MT: 0.36, // Energisa MT
  PA: 0.42, // Equatorial PA
  PR: 0.24, // Copel-DIS
  RS: 0.29, // RGE
  SP: 0.27, // CPFL Paulista e Neoenergia Elektro
};
/** Média das dez distribuidoras da mesma tabela, para os demais estados. */
const FIO_B_SHARE_DEFAULT = 0.33;

export function fioBShare(state?: string): number {
  return FIO_B_SHARE_BY_UF[state as (typeof UFS)[number]] ?? FIO_B_SHARE_DEFAULT;
}

/**
 * Perfil típico por imóvel:
 * - selfUse: parte da geração consumida na hora, que não passa pela rede.
 * - minimumKwh: taxa mínima da ligação (bifásica = 50 kWh, trifásica = 100 kWh).
 */
const PROPERTY_PROFILE: Record<PropertyType, { selfUse: number; minimumKwh: number }> = {
  Residencial: { selfUse: 0.3, minimumKwh: 50 },
  Comercial: { selfUse: 0.5, minimumKwh: 100 },
  Rural: { selfUse: 0.3, minimumKwh: 100 },
  Industrial: { selfUse: 0.5, minimumKwh: 100 },
};

/**
 * Valor de fábrica da geração (kWh por kWp por mês). Enquanto a empresa não digitar
 * um número próprio, o cálculo usa o sol da cidade do cliente (lib/sun.ts), e este
 * valor fica só como reserva se a consulta falhar.
 */
export const AUTO_GENERATION = 120;

/** Maior conta de luz aceita, em R$ por mês. */
export const MAX_BILL = 200_000;

/** Ajuste de custo de estrutura conforme o telhado. */
const ROOF_COST_FACTOR: Record<RoofType, number> = {
  "Cerâmico": 1,
  Fibrocimento: 1,
  "Metálico": 0.97,
  Laje: 1.06,
  Solo: 1.1,
};

export interface SolarParams {
  panelPowerW: number;
  generationKwhPerKwp: number;
  pricePerKwp: number;
  tariffKwh: number;
  monthlyInterestRate: number;
  maxInstallments: number;
}

export interface SimulationInput {
  billValue: number;
  roofType: RoofType;
  propertyType: PropertyType;
  /** UF do imóvel: define o peso do Fio B. */
  state?: string;
  /** Primeiro ano com o sistema ligado. Padrão: calculado pela data de hoje. */
  startYear?: number;
  /** Placas e preço definidos na proposta. Padrão: calculados pela conta de luz. */
  panelsCount?: number;
  price?: number;
}

/** Conta média mensal em um ano, com e sem energia solar. */
export interface YearProjection {
  year: number;
  fioBPercent: number;
  billBefore: number;
  billAfter: number;
  /** Quanto da conta com solar é Fio B (R$/mês). */
  fioBCost: number;
  savings: number;
  /** true quando a conta caiu na taxa mínima da distribuidora. */
  minimumApplied: boolean;
}

/** Uma opção de parcela (prazo em meses e valor mensal). */
export interface Installment {
  months: number;
  value: number;
}

export interface SimulationResult {
  monthlyKwh: number;
  systemKwp: number;
  panelsCount: number;
  panelPowerW: number;
  monthlyGenerationKwh: number;
  /** Economia média mensal no primeiro ano. */
  monthlySavings: number;
  /** Conta média mensal que continua existindo no primeiro ano. */
  billWithSolar: number;
  savings25y: number;
  estimatedPrice: number;
  installments: number;
  installmentValue: number;
  /** Parcelas em vários prazos, do menor para o maior, até o máximo configurado. */
  installmentOptions: Installment[];
  /** Total pago se financiar tudo no prazo máximo. */
  financedTotal: number;
  /** Retorno pagando à vista. */
  paybackYears: number | null;
  startYear: number;
  selfUse: number;
  minimumKwh: number;
  fioBShare: number;
  projection: YearProjection[];
  co2Tons25y: number;
  treesEquivalent: number;
}

export function paramsFromProfile(p: Omit<PublicProfile, "is_active">): SolarParams {
  return {
    panelPowerW: Number(p.panel_power_w),
    generationKwhPerKwp: Number(p.generation_kwh_per_kwp),
    pricePerKwp: Number(p.price_per_kwp),
    tariffKwh: Number(p.tariff_kwh),
    monthlyInterestRate: Number(p.monthly_interest_rate),
    maxInstallments: Number(p.max_installments),
  };
}

/** Parcela pela Tabela Price. ratePercent = juros ao mês em %. */
export function pmt(presentValue: number, ratePercent: number, periods: number): number {
  const i = ratePercent / 100;
  if (periods <= 0) return presentValue;
  if (i <= 0) return presentValue / periods;
  return (presentValue * i) / (1 - Math.pow(1 + i, -periods));
}

/** Prazos oferecidos ao cliente; são filtrados pelo máximo que a empresa configurou. */
const FINANCING_TERMS: number[] = [12, 24, 36, 48, 60, 72, 84, 96, 108, 120];

/** Parcela pela Tabela Price em cada prazo disponível, do menor para o maior. */
export function financingOptions(price: number, ratePercent: number, maxInstallments: number): Installment[] {
  const max = Math.max(1, Math.round(maxInstallments || 1));
  const months = FINANCING_TERMS.filter((m) => m <= max);
  if (!months.includes(max)) months.push(max);
  return Array.from(new Set(months))
    .sort((a, b) => a - b)
    .map((m) => ({ months: m, value: pmt(price, ratePercent, m) }));
}

/** Escolhe até 4 prazos bem espaçados para exibir, sem poluir a tela. */
export function displayInstallments(options: Installment[]): Installment[] {
  let list = options;
  if (list.length > 4) list = list.filter((o) => o.months >= 24);
  if (list.length <= 4) return list;
  const last = list.length - 1;
  const picks = [0, Math.round(last / 3), Math.round((2 * last) / 3), last];
  return Array.from(new Set(picks)).map((i) => list[i]);
}

export function getTemperature(billValue: number): LeadTemperature {
  if (billValue >= 800) return "quente";
  if (billValue >= 400) return "morno";
  return "frio";
}

export function isPropertyType(v: unknown): v is PropertyType {
  return typeof v === "string" && (PROPERTY_TYPES as readonly string[]).includes(v);
}

export function isRoofType(v: unknown): v is RoofType {
  return typeof v === "string" && (ROOF_TYPES as readonly string[]).includes(v);
}

export function isUF(v: unknown): v is (typeof UFS)[number] {
  return typeof v === "string" && (UFS as readonly string[]).includes(v);
}

/** Ano em que o sistema deve estar ligado, pelo horário de Brasília. */
export function defaultStartYear(now: Date = new Date()): number {
  const date = new Date(now.getTime() + ASSUMPTIONS.connectionLeadDays * 86_400_000);
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(date));
}

interface YearInput {
  year: number;
  monthlyKwh: number;
  generationKwh: number;
  tariff: number;
  selfUse: number;
  minimumKwh: number;
  fioBShare: number;
}

/**
 * Conta média de um mês, no ano indicado.
 *  1. Parte da geração é usada na hora e não paga Fio B.
 *  2. O restante vai para a rede e abate o consumo; sobre ele incide o Fio B.
 *  3. O cliente paga (energia que faltou + Fio B) OU a taxa mínima, o que for
 *     maior. Os dois nunca se somam (REN ANEEL 1.059/2023).
 * Sobra de créditos não vira dinheiro, por isso não entra na economia.
 */
export function projectYear(i: YearInput): YearProjection {
  const usedNow = Math.min(i.generationKwh * i.selfUse, i.monthlyKwh);
  const fromGrid = i.monthlyKwh - usedNow;
  const compensated = Math.min(i.generationKwh - usedNow, fromGrid);
  const missing = fromGrid - compensated;

  const percent = fioBPercent(i.year);
  const fioB = compensated * i.tariff * i.fioBShare * percent;
  const energyBill = missing * i.tariff + fioB;
  const minimumBill = i.minimumKwh * i.tariff;

  const billBefore = Math.max(i.monthlyKwh * i.tariff, minimumBill);
  const billAfter = Math.min(billBefore, Math.max(energyBill, minimumBill));

  return {
    year: i.year,
    fioBPercent: percent,
    billBefore,
    billAfter,
    fioBCost: fioB,
    savings: billBefore - billAfter,
    minimumApplied: energyBill < minimumBill,
  };
}

export function calculateSimulation(input: SimulationInput, params: SolarParams): SimulationResult {
  const bill = Math.max(0, Number(input.billValue) || 0);
  const tariff = params.tariffKwh > 0 ? params.tariffKwh : 0.95;
  const generation = params.generationKwhPerKwp > 0 ? params.generationKwhPerKwp : AUTO_GENERATION;
  const panelW = params.panelPowerW > 0 ? params.panelPowerW : 550;
  const pricePerKwp = params.pricePerKwp > 0 ? params.pricePerKwp : 3500;

  const monthlyKwh = bill / tariff;
  const neededKwp = monthlyKwh / generation;
  const panelsCount = input.panelsCount ?? Math.max(1, Math.ceil((neededKwp * 1000) / panelW));
  const systemKwp = (panelsCount * panelW) / 1000;
  const monthlyGenerationKwh = systemKwp * generation;

  const roofFactor = ROOF_COST_FACTOR[input.roofType] ?? 1;
  const estimatedPrice = input.price ?? systemKwp * pricePerKwp * roofFactor;

  const installments = Math.max(1, Math.round(params.maxInstallments || 1));
  const installmentValue = pmt(estimatedPrice, params.monthlyInterestRate, installments);
  const installmentOptions = financingOptions(estimatedPrice, params.monthlyInterestRate, installments);

  const profile = PROPERTY_PROFILE[input.propertyType] ?? PROPERTY_PROFILE.Residencial;
  const share = fioBShare(input.state);
  const startYear = input.startYear ?? defaultStartYear();
  const projection: YearProjection[] = [];

  // Ano a ano: reajuste da tarifa, degradação dos módulos e Fio B de cada ano
  let cumulative = 0;
  let paybackYears: number | null = null;
  let totalGenerationKwh = 0;

  for (let y = 0; y < ASSUMPTIONS.years; y++) {
    const degradation = Math.pow(1 - ASSUMPTIONS.degradationPerYear, y);
    const projected = projectYear({
      year: startYear + y,
      monthlyKwh,
      generationKwh: monthlyGenerationKwh * degradation,
      tariff: tariff * Math.pow(1 + ASSUMPTIONS.tariffIncreasePerYear, y),
      selfUse: profile.selfUse,
      minimumKwh: profile.minimumKwh,
      fioBShare: share,
    });
    projection.push(projected);
    const annualSavings = projected.savings * 12;

    if (
      paybackYears === null &&
      estimatedPrice > 0 &&
      annualSavings > 0 &&
      cumulative + annualSavings >= estimatedPrice
    ) {
      paybackYears = y + (estimatedPrice - cumulative) / annualSavings;
    }

    cumulative += annualSavings;
    totalGenerationKwh += monthlyGenerationKwh * 12 * degradation;
  }

  const co2Tons25y = (totalGenerationKwh / 1000) * ASSUMPTIONS.co2TonsPerMWh;
  const treesEquivalent = Math.max(
    1,
    Math.round((co2Tons25y * 1000) / (ASSUMPTIONS.treeKgCo2PerYear * ASSUMPTIONS.years))
  );

  return {
    monthlyKwh,
    systemKwp,
    panelsCount,
    panelPowerW: panelW,
    monthlyGenerationKwh,
    monthlySavings: projection[0].savings,
    billWithSolar: projection[0].billAfter,
    savings25y: cumulative,
    estimatedPrice,
    installments,
    installmentValue,
    installmentOptions,
    financedTotal: installmentValue * installments,
    paybackYears,
    startYear,
    selfUse: profile.selfUse,
    minimumKwh: profile.minimumKwh,
    fioBShare: share,
    projection,
    co2Tons25y,
    treesEquivalent,
  };
}
