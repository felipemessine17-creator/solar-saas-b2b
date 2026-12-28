import Link from "next/link";
import { ArrowRight, Check, ChevronDown, MessageCircle } from "lucide-react";
import Logo from "@/components/Logo";
import SiteFooter from "@/components/SiteFooter";
import { formatBRL } from "@/lib/format";
import { PLAN_FEATURES, PLANS, TRIAL_DAYS } from "@/lib/subscription";

const STEPS = [
  {
    title: "Você envia o seu link",
    text: "Pelo WhatsApp, no Instagram ou no cartão de visita. A página tem a sua marca e os seus preços.",
  },
  {
    title: "O cliente faz a conta sozinho",
    text: "Ele informa o valor da conta de luz, ou tira uma foto dela, e vê a economia com o sol da cidade dele.",
  },
  {
    title: "Você sabe quem chamar",
    text: "O contato entra na lista do dia, com o motivo e a mensagem pronta. É só tocar e enviar.",
  },
];

const QUESTIONS = [
  {
    q: "Preciso instalar alguma coisa?",
    a: "Não. O Helivo abre no navegador do celular ou do computador.",
  },
  {
    q: "Quanto tempo leva para começar?",
    a: "São quatro passos: colocar o seu WhatsApp, informar quanto cobra, testar o link e enviar para um cliente.",
  },
  {
    q: "Depois do teste, vocês cobram sozinhos?",
    a: "Não. O teste não pede cartão. Se gostar, você paga por Pix, cartão ou boleto, e renova só quando quiser.",
  },
  {
    q: "O cálculo já considera o Fio B?",
    a: "Sim. O cliente vê a conta de luz ano a ano, com a parte do Fio B que a lei prevê e o que ainda não foi definido.",
  },
  {
    q: "E se eu parar de pagar?",
    a: "O seu link sai do ar, mas os seus clientes ficam guardados. Quando voltar, está tudo lá.",
  },
];

const cta =
  "inline-flex min-h-13 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 text-lg font-bold text-slate-900 hover:bg-amber-300";

export default function HomePage() {
  return (
    <div className="bg-white text-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Logo />
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-xl px-4 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
        >
          Entrar
        </Link>
      </header>

      <main>
        <section className="screen-in mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 lg:grid-cols-[1.1fr_1fr] lg:pb-24 lg:pt-14">
          <div>
            <h1 className="text-balance text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Pare de perder cliente por falta de resposta
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 sm:text-xl">
              Para quem vende energia solar sozinho ou com uma equipe pequena. O cliente simula no seu link, e você abre o
              celular já sabendo quem chamar.
            </p>
            <Link href="/login?modo=cadastro" className={`${cta} mt-8 w-full sm:w-auto`}>
              Testar grátis por {TRIAL_DAYS} dias <ArrowRight className="h-5 w-5" />
            </Link>
            <p className="mt-3 text-slate-600">Sem cartão. Depois, {formatBRL(PLANS.mensal.price)} por mês.</p>
          </div>
          <TodayPreview />
        </section>

        <section className="bg-slate-50 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Como funciona</h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-slate-900 text-lg font-bold text-white">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-slate-600">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:py-20 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Um preço, tudo incluído</h2>
            <p className="mt-4 text-lg leading-relaxed text-slate-600">
              Sem fidelidade e sem cobrança automática. Você paga o mês e decide depois se continua.
            </p>
          </div>
          <div className="lift rounded-3xl bg-white p-6 outline-1 outline-slate-200 sm:p-8">
            <p className="flex items-end gap-1.5">
              <span className="text-5xl font-extrabold tracking-tight">{formatBRL(PLANS.mensal.price)}</span>
              <span className="pb-1.5 text-slate-600">por mês</span>
            </p>
            <p className="mt-2 text-slate-600">
              Ou {formatBRL(PLANS.anual.price)} por ano, que dá {formatBRL(PLANS.anual.monthlyEquivalent)} por mês.
            </p>
            <ul className="mt-6 grid gap-3 text-slate-700">
              {PLAN_FEATURES.map((f) => (
                <li key={f} className="flex gap-2.5">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /> {f}
                </li>
              ))}
            </ul>
            <Link href="/login?modo=cadastro" className={`${cta} mt-7 w-full`}>
              Começar o teste grátis
            </Link>
          </div>
        </section>

        <section className="bg-slate-50 py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-5">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Perguntas comuns</h2>
            <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
              {QUESTIONS.map(({ q, a }) => (
                <details key={q} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition group-open:rotate-180" />
                  </summary>
                  <p className="pb-5 leading-relaxed text-slate-600">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

/** Exemplo da tela "Hoje", com nomes inventados. */
function TodayPreview() {
  return (
    <figure className="mx-auto w-full max-w-sm">
      <div className="rounded-[2rem] bg-slate-900 p-2.5 shadow-2xl shadow-slate-900/25">
        <div className="space-y-3 rounded-[1.5rem] bg-slate-50 p-4">
          <p className="pt-1 text-xl font-bold">3 pessoas para chamar hoje</p>
          <div className="rounded-2xl border-l-4 border-emerald-600 bg-white p-4 ring-1 ring-slate-200">
            <p className="font-bold">Marcos Lima</p>
            <p className="text-sm text-slate-700">Aceitou a proposta! Combine os próximos passos</p>
            <p className="mt-3 rounded-xl bg-slate-100 p-3 text-sm leading-relaxed text-slate-700">
              Oi, Marcos! Recebi o seu aceite da proposta, obrigado pela confiança! Podemos combinar os próximos passos?
            </p>
            <p className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 font-semibold text-white">
              <MessageCircle className="h-5 w-5" /> Abrir WhatsApp
            </p>
          </div>
          <div className="rounded-2xl border-l-4 border-red-500 bg-white p-4 ring-1 ring-slate-200">
            <p className="font-bold">Renata Alves</p>
            <p className="text-sm text-slate-700">Simulou hoje e ainda não foi chamada</p>
          </div>
          <div className="rounded-2xl border-l-4 border-amber-400 bg-white p-4 ring-1 ring-slate-200">
            <p className="font-bold">Paulo Teixeira</p>
            <p className="text-sm text-slate-700">Abriu a proposta e ainda não respondeu</p>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm text-slate-600">A tela Hoje, com clientes de exemplo.</figcaption>
    </figure>
  );
}
