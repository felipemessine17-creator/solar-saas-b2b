import Link from "next/link";
import Logo from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-6">
      <div className="screen-in w-full max-w-md text-center">
        <span className="inline-flex">
          <Logo />
        </span>
        <h1 className="mt-8 text-2xl font-bold text-slate-900">Não encontramos esta página</h1>
        <p className="mt-2 text-slate-600">Confira se o endereço está completo ou peça o link de novo para quem enviou.</p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-slate-900 px-6 font-semibold text-white hover:bg-slate-800"
        >
          Ir para o início
        </Link>
      </div>
    </main>
  );
}
