import { ChevronDown } from "lucide-react";
import { formatBRL, formatNumber } from "@/lib/format";
import { FIO_B_UNDEFINED_FROM, type SimulationResult } from "@/lib/solar";

/** Conta antes e depois, com a explicação do Fio B ano a ano. */
export default function SavingsDetails({ result, tariffKwh }: { result: SimulationResult; tariffKwh: number }) {
  const first = result.projection[0];
  const percent = (v: number) => `${formatNumber(v * 100, 0)}%`;

  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <dl className="grid grid-cols-2 divide-x divide-slate-100 text-center">
        <div className="pr-3">
          <dt className="text-sm text-slate-600">Conta sem solar</dt>
          <dd className="mt-0.5 text-xl font-bold text-slate-900">{formatBRL(first.billBefore)}</dd>
        </div>
        <div className="pl-3">
          <dt className="text-sm text-slate-600">Conta com solar</dt>
          <dd className="mt-0.5 text-xl font-bold text-emerald-700">{formatBRL(first.billAfter)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-center text-sm text-slate-600">
        {first.minimumApplied
          ? "O que sobra é a taxa mínima da distribuidora."
          : "O que sobra é principalmente o uso da rede, o Fio B."}
      </p>

      <details className="group mt-3 border-t border-slate-100 pt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
          Como chegamos nesse número
          <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
        </summary>

        <div className="space-y-3 pb-1 text-sm leading-relaxed text-slate-600">
          <p>
            Consideramos que {percent(result.selfUse)} da energia é usada na hora em que é gerada. O resto passa pela rede, e
            sobre ele a distribuidora cobra uma parte do Fio B, que sobe por lei.
          </p>

          <table className="w-full text-right tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-600">
                <th className="py-2 text-left font-medium">Ano</th>
                <th className="py-2 font-medium">Fio B</th>
                <th className="py-2 font-medium">Conta com solar</th>
                <th className="py-2 font-medium">Economia</th>
              </tr>
            </thead>
            <tbody>
              {result.projection.slice(0, 4).map((p) => (
                <tr key={p.year} className="border-b border-slate-100">
                  <td className="py-2 text-left font-medium text-slate-800">{p.year}</td>
                  <td className="py-2">
                    {percent(p.fioBPercent)}
                    {p.year >= FIO_B_UNDEFINED_FROM ? "*" : ""}
                  </td>
                  <td className="py-2">{formatBRL(p.billAfter)}</td>
                  <td className="py-2 font-semibold text-slate-900">{formatBRL(p.savings)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p>
            * A regra a partir de {FIO_B_UNDEFINED_FROM} ainda não foi definida. Usamos 100% como suposição, e o valor final
            pode ser maior ou menor.
          </p>
          <p>
            Nesta estimativa, o Fio B representa {percent(result.fioBShare)} da tarifa de {formatBRL(tariffKwh)} por kWh. A
            conta nunca fica abaixo da taxa mínima de {result.minimumKwh} kWh. A iluminação pública é cobrada à parte.
          </p>
        </div>
      </details>
    </div>
  );
}
