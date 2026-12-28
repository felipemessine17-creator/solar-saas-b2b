"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, LoaderCircle, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isValidPhoneBR } from "@/lib/contact";
import { formatBRL, formatPhoneBR, onlyDigits } from "@/lib/format";
import { calculateSimulation } from "@/lib/solar";
import type { Profile } from "@/lib/types";

/** Valor de fábrica do banco: se continua igual, o preço ainda não foi conferido. */
const FACTORY_PRICE = 3500;
const PANELS = 10;

export interface StepsState {
  price?: boolean;
  tested?: boolean;
  shared?: boolean;
  hidden?: boolean;
}

const storageKey = (id: string) => `helivo-passos-${id}`;

/** Guarda só neste aparelho. Sem armazenamento, o guia continua funcionando até recarregar. */
export function useFirstSteps(profile: Profile, leadCount: number) {
  const [state, setState] = useState<StepsState | null>(null);

  useEffect(() => {
    try {
      setState(JSON.parse(window.localStorage.getItem(storageKey(profile.id)) ?? "{}") as StepsState);
    } catch {
      setState({});
    }
  }, [profile.id]);

  function mark(patch: StepsState) {
    setState((s) => {
      const next = { ...s, ...patch };
      try {
        window.localStorage.setItem(storageKey(profile.id), JSON.stringify(next));
      } catch {
        // Navegador sem armazenamento: vale só nesta visita
      }
      return next;
    });
  }

  const done = [
    Boolean(profile.whatsapp),
    Boolean(state?.price) || Number(profile.price_per_kwp) !== FACTORY_PRICE,
    Boolean(state?.tested) || leadCount > 0,
    Boolean(state?.shared) || leadCount > 1,
  ];
  return { done, mark, visible: state !== null && !state.hidden && done.includes(false) };
}

interface Props {
  profile: Profile;
  done: boolean[];
  onMark: (patch: StepsState) => void;
  onSaved: (profile: Profile) => void;
  onShare: () => void;
}

/** Leva quem acabou de criar a conta até o primeiro cliente. Só o passo atual fica aberto. */
export default function FirstSteps({ profile, done, onMark, onSaved, onShare }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const current = done.indexOf(false);
  const kwp = (PANELS * (Number(profile.panel_power_w) || 550)) / 1000;

  const [phone, setPhone] = useState("");
  const [price, setPrice] = useState(() => String(Math.round(Number(profile.price_per_kwp) * kwp)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceDigits = Number(onlyDigits(price));
  const pricePerKwp = Math.round((priceDigits / kwp) * 100) / 100;
  const validPrice = pricePerKwp >= 500 && pricePerKwp <= 50000;
  const example = validPrice
    ? calculateSimulation(
        { billValue: 500, roofType: "Cerâmico", propertyType: "Residencial" },
        {
          panelPowerW: Number(profile.panel_power_w),
          generationKwhPerKwp: Number(profile.generation_kwh_per_kwp),
          pricePerKwp,
          tariffKwh: Number(profile.tariff_kwh),
          monthlyInterestRate: Number(profile.monthly_interest_rate),
          maxInstallments: Number(profile.max_installments),
        },
      )
    : null;

  async function save(patch: Partial<Profile>, after?: () => void) {
    setSaving(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", profile.id)
      .select("*")
      .single();
    setSaving(false);
    if (err || !data) return setError("Não deu para salvar. Confira a internet e tente de novo.");
    onSaved(data as Profile);
    after?.();
  }

  function savePhone(e: React.FormEvent) {
    e.preventDefault();
    const digits = onlyDigits(phone);
    if (!isValidPhoneBR(digits)) return setError("Digite o DDD e o número. Exemplo: (11) 91234-5678.");
    void save({ whatsapp: digits });
  }

  function savePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!validPrice) {
      return setError(`Digite o valor total, entre ${formatBRL(500 * kwp)} e ${formatBRL(50000 * kwp)}.`);
    }
    void save({ price_per_kwp: pricePerKwp }, () => onMark({ price: true }));
  }

  const input =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg text-slate-900 outline-none focus:border-slate-500 focus:ring-4 focus:ring-slate-100";
  const button =
    "flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 font-semibold text-white hover:bg-slate-800 disabled:opacity-60 sm:w-auto";
  const submit = (text: string) => (
    <button type="submit" disabled={saving} className={button}>
      {saving && <LoaderCircle className="h-5 w-5 animate-spin" />} {text}
    </button>
  );
  const problem = error && (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
      {error}
    </p>
  );

  const steps = [
    {
      title: "Qual é o seu WhatsApp?",
      body: (
        <form onSubmit={savePhone} className="space-y-3">
          <p className="text-slate-600">É por ele que o cliente vai falar com você.</p>
          <input
            aria-label="Seu WhatsApp com DDD"
            inputMode="tel"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => {
              setPhone(formatPhoneBR(e.target.value));
              setError(null);
            }}
            placeholder="(11) 91234-5678"
            className={input}
          />
          {problem}
          {submit("Salvar e continuar")}
        </form>
      ),
    },
    {
      title: `Quanto você cobra por ${PANELS} placas instaladas?`,
      body: (
        <form onSubmit={savePrice} className="space-y-3">
          <p className="text-slate-600">
            O valor total, com inversor e instalação. O número abaixo é só um exemplo: troque pelo seu.
          </p>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg text-slate-600">
              R$
            </span>
            <input
              aria-label={`Preço de ${PANELS} placas instaladas, em reais`}
              inputMode="numeric"
              value={priceDigits ? priceDigits.toLocaleString("pt-BR") : ""}
              onChange={(e) => {
                setPrice(onlyDigits(e.target.value).slice(0, 7));
                setError(null);
              }}
              className={`${input} pl-12`}
            />
          </div>
          {example && (
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
              Quem paga R$ 500 de luz vai ver {example.panelsCount} placas por{" "}
              <strong className="text-slate-900">{formatBRL(example.estimatedPrice)}</strong>.
            </p>
          )}
          {problem}
          {submit("Este é o meu preço")}
        </form>
      ),
    },
    {
      title: "Teste como se fosse o cliente",
      body: (
        <div className="space-y-3">
          <p className="text-slate-600">
            Abra o seu link, faça uma simulação com o seu próprio nome e volte aqui. Você vai ver o contato chegar.
          </p>
          <a
            href={`/${profile.slug}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => onMark({ tested: true })}
            className={button}
          >
            <ExternalLink className="h-5 w-5" /> Abrir o meu link
          </a>
        </div>
      ),
    },
    {
      title: "Envie para um cliente de verdade",
      body: (
        <div className="space-y-3">
          <p className="text-slate-600">Pense em alguém que já perguntou o preço. A mensagem está pronta.</p>
          <button type="button" onClick={onShare} className={button}>
            <MessageCircle className="h-5 w-5" /> Enviar o meu link
          </button>
        </div>
      ),
    },
  ];

  return (
    <section
      aria-labelledby="primeiros-passos"
      className="mx-auto mb-6 max-w-3xl rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-7"
    >
      <h1 id="primeiros-passos" className="text-2xl font-bold tracking-tight text-slate-900">
        Vamos deixar tudo pronto
      </h1>
      <p className="mt-1 text-slate-600">
        {done.filter(Boolean).length} de {steps.length} passos feitos
      </p>

      <ol className="mt-5 space-y-5">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-3" aria-current={i === current ? "step" : undefined}>
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                done[i]
                  ? "bg-emerald-100 text-emerald-800"
                  : i === current
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {done[i] ? <Check className="h-5 w-5" aria-label="Feito" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <h2 className={i === current ? "text-lg font-bold text-slate-900" : "font-medium text-slate-600"}>
                {step.title}
              </h2>
              {i === current && <div className="mt-2">{step.body}</div>}
            </div>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={() => onMark({ hidden: true })}
        className="mt-5 min-h-11 text-sm font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
      >
        Já sei usar, esconder os passos
      </button>
    </section>
  );
}
