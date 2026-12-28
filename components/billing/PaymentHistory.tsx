import { formatBRL, formatDate } from "@/lib/format";
import { PLANS, type PlanType } from "@/lib/subscription";

export interface PaymentRow {
  id: string;
  plan: PlanType;
  amount: number;
  status: "approved" | "refunded" | "charged_back";
  period_start: string | null;
  period_end: string | null;
  created_at: string;
}

const STATUS = { approved: "Pago", refunded: "Estornado", charged_back: "Contestado" } as const;

export default function PaymentHistory({ payments }: { payments: PaymentRow[] }) {
  if (payments.length === 0) return null;
  return (
    <section className="mx-auto mt-12 max-w-4xl">
      <h2 className="text-lg font-bold text-slate-900">Seus pagamentos</h2>
      <ul className="mt-3 divide-y divide-slate-100 rounded-2xl bg-white ring-1 ring-slate-200">
        {payments.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
            <div>
              <p className="font-semibold text-slate-900">{PLANS[p.plan]?.name ?? p.plan}</p>
              <p className="text-slate-600">
                {p.status === "approved" && p.period_start && p.period_end
                  ? `De ${formatDate(new Date(p.period_start))} a ${formatDate(new Date(p.period_end))}`
                  : formatDate(new Date(p.created_at))}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-semibold text-slate-900">{formatBRL(Number(p.amount))}</p>
              <p className={p.status === "approved" ? "text-emerald-700" : "text-red-700"}>{STATUS[p.status]}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
