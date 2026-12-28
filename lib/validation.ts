import { findCity } from "./cities";
import { isPropertyType, isRoofType, isUF, MAX_BILL, type PropertyType, type RoofType } from "./solar";

export interface SimulationPayload {
  billValue: number;
  city: string;
  state: string;
  propertyType: PropertyType;
  roofType: RoofType;
  /** Geração que a tela já mostrou ao cliente. O texto do PDF e o chat usam a mesma. */
  shownGeneration: number | null;
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/**
 * Valida os dados da simulação vindos do navegador. Retorna null se inválido.
 * Cidade que não existe no estado vira "" (nunca segue o texto digitado).
 */
export function parseSimulationPayload(raw: unknown): SimulationPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;

  const billValue = Number(data.billValue);
  if (!Number.isFinite(billValue) || billValue < 30 || billValue > MAX_BILL) return null;

  const propertyType = data.propertyType;
  const roofType = data.roofType;
  if (!isPropertyType(propertyType) || !isRoofType(roofType)) return null;

  const shown = Number(data.generation);
  const state = cleanText(data.state, 2).toUpperCase();

  const uf = isUF(state) ? state : "";

  return {
    billValue: Math.round(billValue * 100) / 100,
    city: findCity(uf, cleanText(data.city, 80)) ?? "",
    state: uf,
    propertyType,
    roofType,
    shownGeneration: shown >= 50 && shown <= 250 ? shown : null,
  };
}

export { cleanText };
