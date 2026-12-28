"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-6">
      <div className="w-full max-w-md text-center">
        <h1 className="text-2xl font-bold text-slate-900">Algo deu errado por aqui</h1>
        <p className="mt-2 text-slate-600">O que já estava salvo continua salvo. Tente abrir de novo.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-slate-900 px-6 font-semibold text-white hover:bg-slate-800"
        >
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
