import { Sun } from "lucide-react";
import { formatBRL, formatDate, formatNumber, formatPhoneBR, readableTextColor, safeColor } from "@/lib/format";
import { ASSUMPTIONS, displayInstallments, FIO_B_UNDEFINED_FROM, type SimulationResult } from "@/lib/solar";
import type { PublicProfile } from "@/lib/types";

interface Props {
  profile: PublicProfile;
  clientName: string;
  clientPhone: string;
  city: string;
  state: string;
  propertyType: string;
  roofType: string;
  billValue: number;
  result: SimulationResult;
  text: string;
  tariffKwh: number;
}

const NEXT_STEPS: [string, string][] = [
  ["Visita técnica", "Avaliamos o telhado, o padrão de entrada e confirmamos o dimensionamento."],
  ["Projeto e homologação", "Cuidamos do projeto elétrico e de toda a aprovação na distribuidora."],
  ["Instalação e economia", "Instalamos o sistema e você começa a gerar a sua própria energia."],
];

/** Remove qualquer resquício de formatação/meta-texto antes de imprimir. */
function cleanParagraphs(text: string): string[] {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/\*\*|__|`|^#{1,6}\s+/gm, "")
    .split(/\n+/)
    .map((p) => p.replace(/^\s*[-•*]\s+/, "").trim())
    .filter(Boolean);
}

/**
 * Layout da estimativa inicial. Fica oculto na tela (hidden) e aparece
 * apenas na impressão (print:block) — o cliente salva como PDF.
 */
export default function ProposalPrint({
  profile,
  clientName,
  clientPhone,
  city,
  state,
  propertyType,
  roofType,
  billValue,
  result,
  text,
  tariffKwh,
}: Props) {
  const brand = safeColor(profile.primary_color);
  const brandText = readableTextColor(brand);
  const today = new Date();
  const proposalNumber = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}${String(
    today.getDate(),
  ).padStart(2, "0")}-${String(today.getHours()).padStart(2, "0")}${String(today.getMinutes()).padStart(2, "0")}`;

  const rows: [string, string][] = [
    ["Potência do sistema", `${formatNumber(result.systemKwp)} kWp`],
    ["Módulos fotovoltaicos", `${result.panelsCount} placas de ${result.panelPowerW} W`],
    ["Geração média estimada", `${formatNumber(result.monthlyGenerationKwh, 0)} kWh/mês`],
    ["Consumo estimado atual", `${formatNumber(result.monthlyKwh, 0)} kWh/mês`],
    ["CO2 evitado em 25 anos", `${formatNumber(result.co2Tons25y, 1)} t (${result.treesEquivalent} árvores)`],
    ["Tipo de imóvel / telhado", `${propertyType} · ${roofType}`],
  ];

  const altInstallments = displayInstallments(result.installmentOptions).filter(
    (o) => o.months !== result.installments
  );
  const finance: [string, string][] = [
    ["Conta de luz atual", `${formatBRL(billValue)}/mês`],
    [`Conta com solar em ${result.startYear}`, `${formatBRL(result.billWithSolar)}/mês`],
    ["Investimento à vista", formatBRL(result.estimatedPrice)],
    ["Financiamento a partir de", `${result.installments}x de ${formatBRL(result.installmentValue)}`],
  ];
  if (altInstallments.length) {
    finance.push(["Outros prazos", altInstallments.map((o) => `${o.months}x ${formatBRL(o.value)}`).join(" · ")]);
  }
  finance.push(["Total financiado", formatBRL(result.financedTotal)]);

  return (
    <div className="hidden bg-white text-slate-900 print:block">
      <div className="mx-auto max-w-[190mm] text-[12px] leading-normal">
        {/* Cabeçalho */}
        <header className="flex items-center justify-between border-b-4 pb-3" style={{ borderColor: brand }}>
          <div className="flex items-center gap-3">
            {profile.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.logo_url} alt={profile.company_name} className="h-12 w-12 object-contain" />
            ) : (
              <span
                className="grid h-12 w-12 place-items-center rounded-xl"
                style={{ backgroundColor: brand, color: brandText }}
              >
                <Sun className="h-8 w-8" />
              </span>
            )}
            <div>
              <p className="text-lg font-bold">{profile.company_name}</p>
              <p className="text-slate-500">
                {profile.consultant_name ? `Consultor: ${profile.consultant_name}` : "Energia Solar Fotovoltaica"}
                {profile.whatsapp
                  ? ` · WhatsApp ${formatPhoneBR(profile.whatsapp.replace(/^55(?=\d{10,11}$)/, ""))}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-slate-500">Estimativa inicial</p>
            <p className="font-semibold">Nº {proposalNumber}</p>
            <p className="text-slate-500">{formatDate(today)}</p>
          </div>
        </header>

        {/* Cliente */}
        <section className="avoid-break mt-4 grid grid-cols-3 gap-4 rounded-lg bg-slate-50 p-3">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Cliente</p>
            <p className="font-semibold">{clientName || "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Contato</p>
            <p className="font-semibold">{clientPhone || "—"}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Local da instalação</p>
            <p className="font-semibold">
              {city || "—"}
              {state ? `/${state}` : ""}
            </p>
          </div>
        </section>

        {/* Destaque */}
        <section className="avoid-break mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg p-3" style={{ backgroundColor: brand, color: brandText }}>
            <p className="text-[10px] uppercase tracking-wide opacity-90">Economia mensal</p>
            <p className="text-xl font-bold">{formatBRL(result.monthlySavings)}</p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Economia em 25 anos</p>
            <p className="text-xl font-bold">{formatBRL(result.savings25y)}</p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">Retorno pagando à vista</p>
            <p className="text-xl font-bold">
              {result.paybackYears ? `${formatNumber(result.paybackYears, 1)} anos` : "—"}
            </p>
          </div>
        </section>

        {/* Texto personalizado */}
        <section className="avoid-break mt-4">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide" style={{ color: brand }}>
            Apresentação
          </h2>
          {cleanParagraphs(text).map((paragraph, i) => (
            <p key={i} className="mb-2 text-[12.5px]">
              {paragraph}
            </p>
          ))}
        </section>

        {/* Tabelas */}
        <section className="mt-4 grid grid-cols-2 gap-5">
          <div className="avoid-break">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide" style={{ color: brand }}>
              Sistema proposto
            </h2>
            <table className="w-full border-collapse">
              <tbody>
                {rows.map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <td className="py-0.5 pr-2 text-slate-500">{k}</td>
                    <td className="py-0.5 text-right font-semibold">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="avoid-break">
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide" style={{ color: brand }}>
              Investimento e retorno
            </h2>
            <table className="w-full border-collapse">
              <tbody>
                {finance.map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <td className="py-0.5 pr-2 text-slate-500">{k}</td>
                    <td className="py-0.5 text-right font-semibold">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Fio B ano a ano */}
        <section className="avoid-break mt-4">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide" style={{ color: brand }}>
            Conta de luz ano a ano
          </h2>
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-slate-300 text-left text-slate-500">
                <th className="py-0.5 font-medium">Ano</th>
                <th className="py-0.5 text-right font-medium">Fio B cobrado</th>
                <th className="py-0.5 text-right font-medium">Sem solar</th>
                <th className="py-0.5 text-right font-medium">Com solar</th>
                <th className="py-0.5 text-right font-medium">Economia</th>
              </tr>
            </thead>
            <tbody>
              {result.projection.slice(0, 4).map((p) => (
                <tr key={p.year} className="border-b border-slate-100">
                  <td className="py-0.5">{p.year}</td>
                  <td className="py-0.5 text-right">
                    {formatNumber(p.fioBPercent * 100, 0)}%{p.year >= FIO_B_UNDEFINED_FROM ? " (suposição)" : ""}
                  </td>
                  <td className="py-0.5 text-right">{formatBRL(p.billBefore)}</td>
                  <td className="py-0.5 text-right">{formatBRL(p.billAfter)}</td>
                  <td className="py-0.5 text-right font-semibold">{formatBRL(p.savings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Próximos passos (texto fixo e comercial — o FAQ/regras internas da empresa NUNCA são impressos) */}
        <section className="avoid-break mt-4">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide" style={{ color: brand }}>
            Próximos passos
          </h2>
          <ol className="grid grid-cols-3 gap-3 text-[11.5px] text-slate-700">
            {NEXT_STEPS.map(([title, description], i) => (
              <li key={title} className="rounded-lg border border-slate-200 p-3">
                <p className="font-semibold text-slate-900">
                  <span className="mr-1" style={{ color: brand }}>
                    {i + 1}.
                  </span>
                  {title}
                </p>
                <p className="mt-0.5">{description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Rodapé */}
        <footer className="avoid-break mt-4 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
          <p>
            Este documento é uma estimativa feita pelo próprio cliente no simulador, sem visita técnica.
            Dimensionamento, preço e condições de pagamento só valem na proposta final, após visita e análise de
            crédito.
          </p>
          <p className="mt-1.5">
            Premissas: tarifa de {formatBRL(tariffKwh)}/kWh com reajuste de{" "}
            {formatNumber(ASSUMPTIONS.tariffIncreasePerYear * 100, 0)}% ao ano; perda de geração de{" "}
            {formatNumber(ASSUMPTIONS.degradationPerYear * 100, 1)}% ao ano; {formatNumber(result.selfUse * 100, 0)}% da
            geração usada na hora; Fio B equivalente a {formatNumber(result.fioBShare * 100, 0)}% da tarifa, cobrado em{" "}
            {result.projection
              .filter((p) => p.year < FIO_B_UNDEFINED_FROM)
              .map((p) => `${formatNumber(p.fioBPercent * 100, 0)}% em ${p.year}, `)
              .join("")}
            e 100% de {FIO_B_UNDEFINED_FROM} em diante, por suposição, porque a regra ainda não foi definida; taxa
            mínima de {result.minimumKwh} kWh. Não inclui iluminação pública, bandeira tarifária nem ligação em média ou
            alta tensão.
          </p>
        </footer>
      </div>
    </div>
  );
}
