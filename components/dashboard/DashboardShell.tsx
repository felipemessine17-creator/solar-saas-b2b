"use client";

/* ==========================================================================
 * ARQUIVO 17 de 17: components/dashboard/DashboardShell.tsx   [ARQUIVO ALTERADO (substituir)]
 * Recurso: teste grátis de 7 dias + bloqueio + Mercado Pago
 *
 * ONDE FICA NO SEU PROJETO (painel EXPLORER do VS Code, à esquerda):
 * solar-saas/   (pasta raiz do projeto)
 *    └── components/
 *         └── dashboard/
 *              └── DashboardShell.tsx   <── ESTE ARQUIVO
 *
 * PASSO A PASSO:
 *   1. No painel EXPLORER (Ctrl+Shift+E), abra a pasta "components/dashboard" e dê dois cliques em DashboardShell.tsx.
 *   2. Clique dentro do arquivo, aperte Ctrl+A e depois Delete (apaga o conteúdo antigo).
 *   3. Cole TODO o conteúdo deste arquivo (inclusive este comentário) > Ctrl+S.
 *
 * PARA NÃO QUEBRAR O PROJETO:
 *   - Instale os 17 arquivos JUNTOS (eles dependem um do outro):
 *    1. supabase/billing.sql  (NOVO)
 *    2. .env.local.example
 *    3. lib/types.ts
 *    4. lib/subscription.ts  (NOVO)
 *    5. lib/mercadopago.ts  (NOVO)
 *    6. lib/supabase/admin.ts  (NOVO)
 *    7. app/api/checkout/route.ts  (NOVO)
 *    8. app/api/webhooks/mercadopago/route.ts  (NOVO)
 *    9. app/api/leads/route.ts
 *   10. app/api/ai/chat/route.ts
 *   11. app/api/ai/proposal/route.ts
 *   12. app/dashboard/page.tsx
 *   13. app/dashboard/assinatura/page.tsx  (NOVO)
 *   14. app/[slug]/page.tsx
 *   15. components/billing/PricingPlans.tsx  (NOVO)
 *   16. components/billing/SubscriptionExpired.tsx  (NOVO)
 *   17. components/dashboard/DashboardShell.tsx
 *   - Não use arquivos com nome trocado pelo navegador, como "route (1).ts":
 *     copie o conteúdo e cole no arquivo com o nome certo.
 *   - No fim, pare o servidor (Ctrl+C no terminal) e rode: npm run dev
 * ========================================================================== */

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, Building2, Clock, CreditCard, LogOut, PhoneCall, Share2, Sun, Users, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDate, readableTextColor, safeColor } from "@/lib/format";
import { PLANS, type AccessState } from "@/lib/subscription";
import { buildCallList } from "@/lib/follow-up";
import type { Lead, Profile } from "@/lib/types";
import CallToday from "./CallToday";
import CompanySettings from "./CompanySettings";
import LeadsCRM from "./LeadsCRM";
import FirstSteps, { useFirstSteps } from "./FirstSteps";
import LeadForm from "./LeadForm";
import ProposalEditor from "./ProposalEditor";
import ShareLink from "./ShareLink";
import { useLeads } from "./useLeads";

type Tab = "hoje" | "crm" | "empresa";

interface Props {
  initialProfile: Profile;
  initialLeads: Lead[];
  userEmail: string;
  /** Calculado no servidor (evita diferença de horário entre servidor e navegador) */
  access: Exclude<AccessState, { kind: "expired" }>;
  paymentStatus: string | null;
  /** Mostra a leitura da conta de luz por foto. */
  aiEnabled: boolean;
}

export default function DashboardShell({
  initialProfile,
  initialLeads,
  userEmail,
  access,
  paymentStatus,
  aiEnabled,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [tab, setTab] = useState<Tab>("hoje");
  const { leads, addLead, proposals, createProposal, refreshing, error, refresh, updateLead, deleteLead } = useLeads(
    initialProfile.id,
    initialLeads,
  );
  // Só no navegador: o relógio do servidor pode estar em outro dia
  const [now, setNow] = useState<Date | null>(null);
  const [origin, setOrigin] = useState("");
  const [showPaymentNotice, setShowPaymentNotice] = useState(Boolean(paymentStatus));

  useEffect(() => {
    setOrigin(window.location.origin);
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const callList = useMemo(
    () => (now ? buildCallList(leads, profile, now, proposals) : null),
    [leads, profile, now, proposals],
  );

  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const steps = useFirstSteps(profile, leads.length);
  // Recarrega o formulário da empresa quando o guia salva algo, para não regravar o valor antigo
  const [formVersion, setFormVersion] = useState(0);

  // Quem testou o próprio link volta para cá e já vê o contato na lista
  useEffect(() => {
    if (!steps.visible) return;
    const onReturn = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [steps.visible, refresh]);
  const [proposalLeadId, setProposalLeadId] = useState<string | null>(null);
  const proposalLead = leads.find((l) => l.id === proposalLeadId) ?? null;

  const publicUrl = `${origin}/${profile.slug}`;

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const tabs: { id: Tab; label: string; icon: typeof Users; badge?: number }[] = [
    { id: "hoje", label: "Hoje", icon: PhoneCall, badge: callList?.due.length },
    { id: "crm", label: "Clientes", icon: Users },
    { id: "empresa", label: "Empresa", icon: Building2 },
  ];

  const plural = (n: number) => (n === 1 ? "resta 1 dia" : `restam ${n} dias`);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Barra de teste grátis / vencimento próximo */}
      {access.kind === "trial" && (
        <div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 ring-1 ring-amber-200">
          <Clock className="mr-1.5 inline h-4 w-4 -translate-y-px" />
          Teste grátis: {plural(access.daysLeft)}.{" "}
          <Link
            href="/dashboard/assinatura"
            className="-my-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-2 hover:text-amber-700"
          >
            Assinar agora
          </Link>
        </div>
      )}
      {access.kind === "active" && access.daysLeft !== null && access.daysLeft <= 7 && (
        <div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 ring-1 ring-amber-200">
          <Clock className="mr-1.5 inline h-4 w-4 -translate-y-px" />
          Sua assinatura vence em breve ({plural(access.daysLeft)}).{" "}
          <Link
            href="/dashboard/assinatura"
            className="-my-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-2 hover:text-amber-700"
          >
            Renovar agora
          </Link>
        </div>
      )}

      {/* Retorno do Mercado Pago */}
      {showPaymentNotice && paymentStatus && (
        <div
          className={`flex items-center justify-center gap-3 px-4 py-2.5 text-sm ${
            paymentStatus === "sucesso"
              ? "bg-emerald-50 text-emerald-800"
              : paymentStatus === "pendente"
                ? "bg-amber-50 text-amber-900"
                : "bg-red-50 text-red-700"
          }`}
        >
          <span>
            {paymentStatus === "sucesso" &&
              (access.kind === "active"
                ? `Pagamento confirmado! Sua assinatura${access.plan ? ` ${access.plan === "anual" ? "anual" : "mensal"}` : ""} está ativa${
                    profile.subscription_ends_at ? ` até ${formatDate(new Date(profile.subscription_ends_at))}` : ""
                  }.`
                : "Pagamento recebido! A confirmação do Mercado Pago pode levar alguns minutos.")}
            {paymentStatus === "pendente" &&
              "Pagamento pendente. Assim que for aprovado, sua assinatura é ativada automaticamente."}
            {paymentStatus === "falhou" &&
              "O pagamento não foi concluído. Você pode tentar novamente na página de planos."}
          </span>
          <button
            onClick={() => {
              setShowPaymentNotice(false);
              router.replace("/dashboard");
            }}
            className="rounded-full p-1 hover:bg-black/5"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {profile.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.logo_url}
                alt={profile.company_name}
                className="h-10 w-10 rounded-xl object-contain ring-1 ring-slate-200"
              />
            ) : (
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                style={{
                  backgroundColor: safeColor(profile.primary_color),
                  color: readableTextColor(safeColor(profile.primary_color)),
                }}
              >
                <Sun className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{profile.company_name}</p>
              <p className="truncate text-xs text-slate-500">{userEmail}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSharing(true)}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Share2 className="h-4 w-4" /> Meu link
            </button>
            <Link
              href="/dashboard/assinatura"
              className="hidden min-h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:flex"
              title={access.kind === "active" ? "Minha assinatura" : "Ver planos"}
            >
              {access.kind === "active" ? (
                <BadgeCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              <span>
                {access.kind === "active"
                  ? access.plan && (access.plan === "mensal" || access.plan === "anual")
                    ? PLANS[access.plan].name
                    : "Assinatura"
                  : "Planos"}
              </span>
            </Link>
            <button
              onClick={signOut}
              className="hidden min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-800 sm:flex"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Telas"
          className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-7xl grid-cols-3 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:static sm:flex sm:gap-1 sm:border-t-0 sm:bg-transparent sm:px-6"
        >
          {tabs.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                window.scrollTo({ top: 0 });
              }}
              aria-current={tab === id ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-sm font-semibold sm:min-h-12 sm:flex-row sm:gap-2 sm:border-b-2 sm:border-t-0 sm:px-3 ${
                tab === id
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span className="relative">
                <Icon className="h-6 w-6 sm:h-4 sm:w-4" />
                {Boolean(badge) && (
                  <span className="absolute -right-3 -top-2 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold leading-5 text-white sm:hidden">
                    {badge}
                  </span>
                )}
              </span>
              {label}
              {Boolean(badge) && (
                <span className="hidden rounded-full bg-red-600 px-2 text-xs font-bold leading-5 text-white sm:inline">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 sm:pb-10">
        {!profile.whatsapp && !(steps.visible && tab === "hoje") && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <p>
              <strong>Falta o seu WhatsApp.</strong> Sem ele, o cliente termina a simulação e não consegue falar com
              você.
            </p>
            <button
              type="button"
              onClick={() => setTab("empresa")}
              className="min-h-11 rounded-xl bg-amber-900 px-4 font-semibold text-white"
            >
              Preencher agora
            </button>
          </div>
        )}
        {/* As abas ficam montadas para não perder edições/estado ao alternar */}
        <div className={tab === "hoje" ? "screen-in block" : "hidden"}>
          {steps.visible && (
            <FirstSteps
              profile={profile}
              done={steps.done}
              onMark={steps.mark}
              onSaved={(next) => {
                setProfile(next);
                setFormVersion((v) => v + 1);
              }}
              onShare={() => setSharing(true)}
            />
          )}
          {/* No começo, sem clientes, só o guia: uma coisa de cada vez */}
          {(!steps.visible || leads.length > 0) && (
            <CallToday
              onShare={() => setSharing(true)}
              onAdd={() => setAdding(true)}
              leads={leads}
              list={callList}
              error={error}
              onUpdate={updateLead}
              proposals={proposals}
              onOpenProposal={setProposalLeadId}
            />
          )}
        </div>
        <div className={tab === "empresa" ? "screen-in block" : "hidden"}>
          <CompanySettings key={formVersion} profile={profile} onSaved={setProfile} />
          <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:hidden">
            <h2 className="font-semibold text-slate-900">Minha conta</h2>
            <p className="mt-1 break-all text-sm text-slate-600">{userEmail}</p>
            <div className="mt-4 grid gap-3">
              <Link
                href="/dashboard/assinatura"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-slate-800 ring-1 ring-slate-300"
              >
                <CreditCard className="h-5 w-5" /> {access.kind === "active" ? "Minha assinatura" : "Ver planos"}
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-5 w-5" /> Sair
              </button>
            </div>
          </section>
        </div>
        <div className={tab === "crm" ? "screen-in block" : "hidden"}>
          <LeadsCRM
            profile={profile}
            leads={leads}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
            onUpdate={updateLead}
            onDelete={deleteLead}
            onAdd={() => setAdding(true)}
            onShare={() => setSharing(true)}
            proposals={proposals}
            onOpenProposal={setProposalLeadId}
          />
        </div>
      </main>

      {sharing && (
        <ShareLink
          profile={profile}
          url={publicUrl}
          onShared={() => steps.mark({ shared: true })}
          onClose={() => setSharing(false)}
        />
      )}

      {adding && (
        <LeadForm
          slug={profile.slug}
          leads={leads}
          aiEnabled={aiEnabled}
          onAdded={(lead) => {
            addLead(lead);
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}

      {proposalLead && (
        <ProposalEditor
          key={proposalLead.id}
          lead={proposalLead}
          profile={profile}
          current={proposals.get(proposalLead.id) ?? null}
          onCreate={createProposal}
          onClose={() => setProposalLeadId(null)}
        />
      )}
    </div>
  );
}
