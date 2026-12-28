import { Check, MapPin, Sun } from "lucide-react";
import { formatBRL, formatNumber, readableTextColor, safeColor } from "@/lib/format";
import type { ProposalContent } from "@/lib/proposal";

/** Corpo da proposta. Usado na página do cliente e na prévia do integrador. */
export default function ProposalView({
  content: c,
  companyName,
  validUntil,
}: {
  content: ProposalContent;
  companyName: string;
  /** AAAA-MM-DD */
  validUntil: string;
}) {
  const brand = safeColor(c.brand_color);
  const brandText = readableTextColor(brand);
  const kwp = (c.panels_count * c.panel_power_w) / 1000;
  const savings = c.bill_before - c.bill_after;
  const validText = validUntil.split("-").reverse().join("/");

  const system: [string, string][] = [
    ["Placas", `${c.panels_count} de ${formatNumber(c.panel_power_w, 0)} W${c.panel_brand ? `, ${c.panel_brand}` : ""}`],
    ["Potência total", `${formatNumber(kwp)} kWp`],
    ...(c.inverter ? ([["Inversor", c.inverter]] as [string, string][]) : []),
    ["Geração estimada", `${formatNumber(c.generation_kwh, 0)} kWh por mês`],
    ...(c.deadline ? ([["Prazo", c.deadline]] as [string, string][]) : []),
  ];
  const section = "rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6";
  const title = "text-lg font-bold text-slate-900";

  return (
    <div className="space-y-4">
      <header className="rounded-3xl p-5 sm:p-6" style={{ backgroundColor: brand, color: brandText }}>
        <div className="flex items-center gap-3">
          {c.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.logo_url} alt="" className="h-11 w-11 rounded-xl bg-white object-contain p-1" />
          ) : (
            <Sun className="h-8 w-8" aria-hidden="true" />
          )}
          <p className="font-semibold">{companyName}</p>
        </div>
        <h1 className="mt-5 text-2xl font-bold leading-tight">Proposta de energia solar para {c.client_name}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {c.city && (
            <span className="flex items-center gap-1">
              <MapPin className="h-4 w-4" aria-hidden="true" /> {c.city}
              {c.state && `/${c.state}`}
            </span>
          )}
          <span>Válida até {validText}</span>
        </p>
      </header>

      {c.intro && <p className={`${section} whitespace-pre-wrap leading-relaxed text-slate-700`}>{c.intro}</p>}

      <section className={section}>
        <h2 className={title}>Investimento</h2>
        <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">{formatBRL(c.price)}</p>
        <p className="text-sm text-slate-600">à vista</p>
        {c.installments > 0 && (
          <p className="mt-3 text-slate-800">
            ou <strong>{c.installments}x de {formatBRL(c.installment_value)}</strong>
            <span className="block text-sm text-slate-600">
              Total parcelado: {formatBRL(c.installments * c.installment_value)}. Sujeito a análise de crédito.
            </span>
          </p>
        )}
        {c.payment_terms && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{c.payment_terms}</p>}
      </section>

      <section className={section}>
        <h2 className={title}>Sua conta de luz</h2>
        <dl className="mt-3 grid grid-cols-2 divide-x divide-slate-200">
          <div className="pr-4">
            <dt className="text-sm text-slate-600">Sem solar</dt>
            <dd className="text-xl font-bold text-slate-900">{formatBRL(c.bill_before)}</dd>
          </div>
          <div className="pl-4">
            <dt className="text-sm text-slate-600">Com solar</dt>
            <dd className="text-xl font-bold text-emerald-700">{formatBRL(c.bill_after)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm leading-relaxed text-slate-700">
          Economia estimada de <strong>{formatBRL(savings)} por mês</strong> em {c.savings_year}
          {c.payback_years ? `, com retorno em cerca de ${formatNumber(c.payback_years, 1)} anos pagando à vista` : ""}.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          Valores estimados pela conta informada, já com o Fio B. A economia muda com o seu consumo, o clima e a tarifa. Não
          inclui iluminação pública nem bandeira tarifária.
        </p>
      </section>

      <section className={section}>
        <h2 className={title}>O sistema</h2>
        <dl className="mt-2 divide-y divide-slate-100">
          {system.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5 text-sm">
              <dt className="text-slate-600">{label}</dt>
              <dd className="text-right font-semibold text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {c.included.length > 0 && (
        <section className={section}>
          <h2 className={title}>O que está incluso</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {c.included.map((item, i) => (
              <li key={i} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" /> {item}
              </li>
            ))}
          </ul>
        </section>
      )}

      {c.warranties && (
        <section className={section}>
          <h2 className={title}>Garantias</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{c.warranties}</p>
        </section>
      )}
    </div>
  );
}
