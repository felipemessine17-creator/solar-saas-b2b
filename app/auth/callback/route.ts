import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Recebe os links de e-mail do Supabase (confirmar cadastro e recuperar senha) e cria a sessão. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // O tipo aparece no retorno da biblioteca, mas não na tipagem dela
      const type = (data as { redirectType?: string | null }).redirectType;
      return NextResponse.redirect(`${origin}${type === "recovery" ? "/login/nova-senha" : "/dashboard"}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?erro=confirmacao`);
}
