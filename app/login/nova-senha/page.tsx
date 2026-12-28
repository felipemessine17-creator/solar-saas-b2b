"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const MIN = 8;

/** Aberta pelo link do e-mail de recuperação, com a sessão já criada em /auth/callback. */
export default function NewPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setReady(Boolean(data.user)));
  }, [supabase]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < MIN) return setError(`Use pelo menos ${MIN} caracteres.`);
    setSaving(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setSaving(false);
      const m = err.message.toLowerCase();
      return setError(
        m.includes("different from the old")
          ? "A nova senha precisa ser diferente da antiga."
          : m.includes("weak") || m.includes("password should")
            ? "Senha fraca. Misture letras, números e símbolos."
            : "Não deu para salvar agora. Peça um novo link e tente de novo."
      );
    }
    // Quem tiver a senha antiga perde o acesso nos outros aparelhos
    await supabase.auth.signOut({ scope: "others" }).catch(() => undefined);
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-5">
      <div className="screen-in w-full max-w-md rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
        <h1 className="text-2xl font-bold text-slate-900">Criar nova senha</h1>

        {ready === null && <LoaderCircle className="mt-6 h-6 w-6 animate-spin text-slate-500" aria-label="Carregando" />}

        {ready === false && (
          <>
            <p className="mt-2 text-slate-600">Este link venceu ou já foi usado. Peça um novo.</p>
            <Link
              href="/login?modo=recuperar"
              className="mt-6 flex min-h-12 items-center justify-center rounded-xl bg-slate-900 font-semibold text-white hover:bg-slate-800"
            >
              Pedir novo link
            </Link>
          </>
        )}

        {ready && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-800">Nova senha</span>
              <input
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 outline-none focus:border-slate-500 focus:ring-4 focus:ring-slate-100"
              />
              <span className="mt-1 block text-sm text-slate-600">Pelo menos {MIN} caracteres.</span>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-5 w-5" />
              Mostrar senha
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="h-5 w-5 animate-spin" />} Salvar e entrar
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
