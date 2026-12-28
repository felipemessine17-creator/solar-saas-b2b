import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FileClock, MessageCircle } from "lucide-react";
import ProposalResponse from "@/components/public/ProposalResponse";
import ProposalView from "@/components/public/ProposalView";
import { whatsappLink } from "@/lib/format";
import { isProposalsMissing, PROPOSAL_TOKEN, readContent, type PublicProposal } from "@/lib/proposal";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ previa?: string | string[] }>;
};

const getProposal = cache(async (token: string): Promise<PublicProposal | null> => {
  if (!PROPOSAL_TOKEN.test(token)) return null;
  const { data, error } = await createPublicClient().rpc("get_public_proposal", { p_token: token }).maybeSingle();
  if (error) {
    if (isProposalsMissing(error.code)) return null;
    throw new Error(`[proposta] ${error.message}`);
  }
  return (data as unknown as PublicProposal | null) ?? null;
});

/** Sem nome do cliente nem valores: isto aparece na prévia do WhatsApp. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const proposal = await getProposal((await params).token);
  return {
    title: proposal ? `Proposta de energia solar | ${proposal.company_name}` : "Proposta não encontrada",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

const CLOSED = {
  expired: { title: "Esta proposta venceu", text: "Peça uma nova proposta para a empresa." },
  canceled: { title: "Esta proposta não está mais disponível", text: "Fale com a empresa para saber mais." },
  replaced: { title: "Esta proposta foi atualizada", text: "Existe uma versão mais nova. Peça o novo link para a empresa." },
} as const;

export default async function ProposalPage({ params, searchParams }: PageProps) {
  const { token } = await params;
  const proposal = await getProposal(token);
  if (!proposal) notFound();

  const preview = (await searchParams).previa === "1";
  const content = readContent(proposal.content);
  const whatsappUrl = proposal.whatsapp
    ? whatsappLink(proposal.whatsapp, "Olá! Quero falar sobre a proposta de energia solar que recebi.")
    : null;

  if (proposal.state !== "valid" || !content) {
    const closed = CLOSED[proposal.state === "valid" ? "canceled" : proposal.state];
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-5">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
          <FileClock className="mx-auto h-10 w-10 text-slate-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">{closed.title}</h1>
          <p className="mt-2 text-slate-600">{closed.text}</p>
          <p className="mt-1 text-sm text-slate-600">{proposal.company_name}</p>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 font-semibold text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-5 w-5" /> Falar com a empresa
            </a>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-5 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-4">
        <ProposalView content={content} companyName={proposal.company_name} validUntil={proposal.valid_until} />
        <ProposalResponse token={token} initialResponse={proposal.response} preview={preview} whatsappUrl={whatsappUrl} />
      </div>
    </main>
  );
}
