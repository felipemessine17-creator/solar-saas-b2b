import { FileText } from "lucide-react";
import { proposalStatus, type Proposal } from "@/lib/proposal";

const TONE = { good: "text-emerald-700", warn: "text-amber-800", neutral: "text-slate-600" } as const;

/** Botão da proposta + situação dela, igual nas telas "Chamar hoje" e CRM. */
export default function ProposalActions({
  proposal,
  today,
  onOpen,
}: {
  proposal: Proposal | null;
  today: string;
  onOpen: () => void;
}) {
  const status = proposal ? proposalStatus(proposal, today) : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
    >
      <FileText className="h-4 w-4 shrink-0" />
      {proposal ? "Ver proposta" : "Criar proposta"}
      {status && <span className={`ml-auto text-right font-medium ${TONE[status.tone]}`}>{status.text}</span>}
    </button>
  );
}
