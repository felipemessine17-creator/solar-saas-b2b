import Link from "next/link";
import { COMPANY, COMPANY_READY, LEGAL_UPDATED } from "@/lib/company";
import SiteFooter from "./SiteFooter";
import Logo from "./Logo";

export interface LegalSection {
  title: string;
  body: React.ReactNode;
}

export default function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-3xl items-center px-5 py-4">
          <Link href="/" className="rounded-lg">
            <Logo />
          </Link>
        </div>
      </header>
      <main className="screen-in mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-lg leading-relaxed text-slate-600">{intro}</p>
        <p className="mt-2 text-sm text-slate-600">Atualizado em {LEGAL_UPDATED}.</p>
        {!COMPANY_READY && (
          <p role="note" className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
            Rascunho: faltam os dados da empresa responsável.
          </p>
        )}
        <div className="mt-10 space-y-9">
          {sections.map((s) => (
            <section key={s.title}>
              <h2 className="text-xl font-bold">{s.title}</h2>
              <div className="mt-2 space-y-3 leading-relaxed text-slate-700 [&_a]:font-medium [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
                {s.body}
              </div>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** "Empresa X, CNPJ 00..., contato@..." ou um aviso claro de que falta preencher. */
export function Responsible() {
  return (
    <p>
      {COMPANY.name || "[razão social]"}, CNPJ {COMPANY.cnpj || "[CNPJ]"}. Contato:{" "}
      {COMPANY.email ? <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> : "[e-mail]"}.
    </p>
  );
}
