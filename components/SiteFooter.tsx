import Link from "next/link";
import { COMPANY } from "@/lib/company";

const link = "inline-flex min-h-11 items-center hover:text-slate-900 hover:underline";

export default function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-6 text-sm text-slate-600">
        <p>
          © {new Date().getFullYear()} {COMPANY.name || "Helivo"}
          {COMPANY.cnpj && ` · CNPJ ${COMPANY.cnpj}`}
        </p>
        <nav aria-label="Rodapé" className="flex flex-wrap gap-x-6">
          <Link href="/privacidade" className={link}>
            Privacidade
          </Link>
          <Link href="/termos" className={link}>
            Termos de uso
          </Link>
          <Link href="/login" className={link}>
            Entrar
          </Link>
        </nav>
      </div>
    </footer>
  );
}
