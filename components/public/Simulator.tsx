"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  CreditCard,
  Factory,
  FileDown,
  House,
  LayoutGrid,
  LoaderCircle,
  Lock,
  MessageCircle,
  PiggyBank,
  RotateCcw,
  Sun,
  Tractor,
  TreePine,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  AUTO_GENERATION,
  calculateSimulation,
  MAX_BILL,
  paramsFromProfile,
  PROPERTY_TYPES,
  ROOF_TYPES,
  UFS,
  displayInstallments,
  type PropertyType,
  type RoofType,
} from "@/lib/solar";
import {
  formatBRL,
  formatBRLShort,
  formatNumber,
  formatPhoneBR,
  onlyDigits,
  parseMoney,
  readableTextColor,
  safeColor,
  whatsappLink,
} from "@/lib/format";
import { fetchCityGeneration } from "@/lib/city-sun";
import { isValidName, isValidPhoneBR } from "@/lib/contact";
import type { PublicProfile } from "@/lib/types";
import BillReader from "./BillReader";
import ChatWidget from "./ChatWidget";
import CityPicker from "./CityPicker";
import ProposalPrint from "./ProposalPrint";
import SavingsDetails from "./SavingsDetails";

type Step = 1 | 2 | 3;

const PROPERTY_ICONS: Record<PropertyType, typeof House> = {
  Residencial: House,
  Comercial: Building2,
  Rural: Tractor,
  Industrial: Factory,
};

const SLIDER_MIN = 100;
const SLIDER_MAX = 5000;

export default function Simulator({ profile, aiEnabled }: { profile: PublicProfile; aiEnabled: boolean }) {
  const brand = safeColor(profile.primary_color);
  const brandText = readableTextColor(brand);
  /** Geração na cidade do cliente. null = ainda não consultada ou indisponível. */
  const [generation, setGeneration] = useState<number | null>(null);
  const params = useMemo(
    () => paramsFromProfile(generation ? { ...profile, generation_kwh_per_kwp: generation } : profile),
    [profile, generation],
  );

  const [step, setStep] = useState<Step>(1);
  const [bill, setBill] = useState(450);
  const [billInput, setBillInput] = useState("450");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const [propertyType, setPropertyType] = useState<PropertyType>("Residencial");
  const [roofType, setRoofType] = useState<RoofType>("Cerâmico");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState(""); // honeypot anti-bot
  const [cityVersion, setCityVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [proposalText, setProposalText] = useState<string | null>(null);
  const [proposalLoading, setProposalLoading] = useState(false);
  const [printRequested, setPrintRequested] = useState(false);

  // Já consulta o sol da cidade enquanto o cliente preenche o resto
  useEffect(() => {
    setGeneration(null);
    if (!city || !uf || Number(profile.generation_kwh_per_kwp) !== AUTO_GENERATION) return;
    let current = true;
    void fetchCityGeneration(uf, city).then((g) => current && setGeneration(g));
    return () => {
      current = false;
    };
  }, [city, uf, profile.generation_kwh_per_kwp]);

  const result = useMemo(
    () => calculateSimulation({ billValue: bill, roofType, propertyType, state: uf }, params),
    [bill, roofType, propertyType, uf, params],
  );

  const simulationPayload = useMemo(
    () => ({ billValue: bill, city, state: uf, propertyType, roofType, generation: params.generationKwhPerKwp }),
    [bill, city, uf, propertyType, roofType, params.generationKwhPerKwp],
  );

  // Abre a janela de impressão depois que o texto da proposta foi renderizado
  useEffect(() => {
    if (!printRequested || !proposalText) return;
    const timer = setTimeout(() => {
      const previousTitle = document.title;
      document.title = `Estimativa ${profile.company_name} - ${name.trim() || "Cliente"}`;
      window.print();
      document.title = previousTitle;
      setPrintRequested(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [printRequested, proposalText, profile.company_name, name]);

  // Se o cliente mudar algum dado, a proposta precisa ser regerada
  useEffect(() => {
    setProposalText(null);
  }, [bill, roofType, propertyType, city, uf, name]);

  function updateBillFromInput(value: string) {
    // Mantém vírgula e ponto: "450,00" é 450, não 45000
    const text = value.replace(/[^\d.,]/g, "").slice(0, 12);
    setBillInput(text);
    setBill(parseMoney(text) || 0);
  }

  function updateBillFromSlider(value: number) {
    setBill(value);
    setBillInput(String(value).replace(".", ","));
  }

  const step1Valid = bill >= 50 && bill <= MAX_BILL && city !== "" && uf !== "";
  const phoneDigits = onlyDigits(phone);
  const nameOk = isValidName(name);
  const phoneOk = isValidPhoneBR(phoneDigits);
  const step2Valid = nameOk && phoneOk;

  async function goToResult() {
    if (!step2Valid) return;
    setSaving(true);
    setError(null);
    setNotSaved(false);
    const send = () =>
      fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: profile.slug,
          name: name.trim(),
          whatsapp: phoneDigits,
          website,
          ...simulationPayload,
        }),
      });
    try {
      let res = await send().catch(() => null);
      // Falha de rede ou do servidor: espera um pouco e tenta mais uma vez
      if (!res || res.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        res = await send();
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
        if (data.field) {
          // Dado recusado pelo servidor: volta para o cliente corrigir
          setError(data.error ?? "Confira os seus dados.");
          setStep(data.field === "city" ? 1 : 2);
          return;
        }
        console.warn("Lead não salvo:", data.error);
        setNotSaved(true);
      } else {
        // Mostra exatamente a conta que ficou no cadastro
        const saved = (await res.json().catch(() => ({}))) as { generation?: number | null };
        if (saved.generation !== undefined) setGeneration(saved.generation);
      }
    } catch (err) {
      // Nunca bloqueia o cliente de ver o resultado
      console.warn("Falha ao salvar lead", err);
      setNotSaved(true);
    } finally {
      setSaving(false);
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDownloadPdf() {
    if (proposalText) {
      setPrintRequested(true);
      return;
    }
    setProposalLoading(true);
    try {
      const res = await fetch("/api/ai/proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: profile.slug, clientName: name.trim(), ...simulationPayload }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string };
      setProposalText(
        data.text ||
          `${name.trim().split(" ")[0] || "Olá"}, preparamos esta proposta com base na sua conta de luz. O sistema de ${formatNumber(
            result.systemKwp,
          )} kWp pode reduzir sua conta em cerca de ${formatBRL(result.monthlySavings)} por mês. Vamos agendar uma visita técnica para validar o projeto?`,
      );
      setPrintRequested(true);
    } catch {
      setError("Não foi possível gerar a proposta agora. Tente novamente.");
    } finally {
      setProposalLoading(false);
    }
  }

  const consultant = profile.consultant_name || "equipe";
  const whatsappSummary = [
    `Olá${profile.consultant_name ? `, ${profile.consultant_name}` : ""}! Fiz a simulação de energia solar no site da ${profile.company_name}:`,
    "",
    `👤 Nome: ${name.trim()}`,
    `📍 Cidade: ${city.trim()}/${uf}`,
    `🏠 Imóvel: ${propertyType} | Telhado: ${roofType}`,
    `💡 Conta de luz: ${formatBRL(bill)}/mês`,
    `☀️ Sistema: ${formatNumber(result.systemKwp)} kWp (${result.panelsCount} placas de ${result.panelPowerW} W)`,
    `💰 Economia estimada: ${formatBRL(result.monthlySavings)}/mês | ${formatBRLShort(result.savings25y)} em 25 anos`,
    `💳 Investimento: ${formatBRL(result.estimatedPrice)} à vista ou ${result.installments}x de ${formatBRL(result.installmentValue)}`,
    `🌱 CO2 evitado: ${formatNumber(result.co2Tons25y, 1)} t em 25 anos`,
    "",
    "Gostaria de receber a proposta oficial!",
  ].join("\n");

  const cssVars = { "--brand": brand, "--brand-contrast": brandText } as React.CSSProperties;

  const primaryBtn =
    "flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-base font-semibold shadow-lg transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50";
  const label = "mb-1.5 block text-sm font-medium text-slate-700";
  const input =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[var(--brand)] focus:ring-4 focus:ring-slate-100";

  return (
    <div style={cssVars} className="min-h-screen bg-slate-50">
      <div className="print:hidden">
        {/* Topo com a marca */}
        <header
          className="relative overflow-hidden px-5 pb-24 pt-6"
          style={{ background: `linear-gradient(135deg, ${brand} 0%, ${brand}cc 60%, #0f172a 140%)`, color: brandText }}
        >
          <div className="mx-auto flex max-w-xl items-center gap-3">
            {profile.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.logo_url}
                alt={profile.company_name}
                className="h-11 w-11 rounded-xl bg-white object-contain p-1 shadow"
              />
            ) : (
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/20">
                <Sun className="h-6 w-6" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold">{profile.company_name}</p>
              <p className="text-xs opacity-80">Simulador de energia solar</p>
            </div>
          </div>
          <div className="mx-auto mt-6 max-w-xl">
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl">
              {step === 3 ? "Sua simulação está pronta" : "Descubra quanto você economiza com energia solar"}
            </h1>
            <p className="mt-1 text-sm opacity-85">
              {step === 3
                ? "Valores estimados com base na sua conta de luz."
                : "Leva menos de 1 minuto. Sem compromisso."}
            </p>
          </div>
        </header>

        <main className="relative z-10 mx-auto -mt-16 max-w-xl px-4 pb-10">
          {/* Progresso */}
          <div className="mb-3 flex items-center gap-2 px-1">
            {[1, 2, 3].map((s) => (
              <div key={s} className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/20">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: step >= s ? "100%" : "0%", backgroundColor: "#ffffff" }}
                />
              </div>
            ))}
          </div>

          {/* PASSO 1 */}
          {step === 1 && (
            <section className="animate-fade-up space-y-6 rounded-3xl bg-white p-5 shadow-xl shadow-slate-200/60 ring-1 ring-slate-100 sm:p-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Passo 1 de 3</p>
                <h2 className="text-lg font-bold text-slate-900">Sobre a sua conta de luz</h2>
              </div>

              <div>
                <label className={label}>Valor médio da conta de luz</label>
                <div className="flex items-center gap-2 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-100">
                  <span className="text-xl font-semibold text-slate-500">R$</span>
                  <input
                    inputMode="decimal"
                    value={billInput}
                    onChange={(e) => updateBillFromInput(e.target.value)}
                    className="w-full bg-transparent text-3xl font-bold text-slate-900 outline-none"
                    aria-label="Valor da conta de luz"
                  />
                  <span className="text-sm text-slate-500">/mês</span>
                </div>
                <input
                  type="range"
                  min={SLIDER_MIN}
                  max={SLIDER_MAX}
                  step={10}
                  value={Math.min(Math.max(bill, SLIDER_MIN), SLIDER_MAX)}
                  onChange={(e) => updateBillFromSlider(Number(e.target.value))}
                  aria-label="Ajustar o valor da conta"
                  style={
                    {
                      "--fill": `${((Math.min(Math.max(bill, SLIDER_MIN), SLIDER_MAX) - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100}%`,
                    } as React.CSSProperties
                  }
                  className="brand-range mt-3 w-full cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-xs text-slate-500">
                  <span>{formatBRLShort(SLIDER_MIN)}</span>
                  <span>{formatBRLShort(SLIDER_MAX)}+</span>
                </div>
                {aiEnabled && (
                  <div className="mt-4">
                    <BillReader
                      slug={profile.slug}
                      onRead={(r) => {
                        updateBillFromSlider(r.billValue);
                        if (r.state) {
                          setUf(r.state);
                          setCity(r.city);
                          setCityVersion((v) => v + 1);
                        }
                      }}
                    />
                  </div>
                )}
                {bill < 50 && <p className="mt-2 text-xs text-red-600">Informe um valor a partir de R$ 50.</p>}
                {bill > MAX_BILL && (
                  <p className="mt-2 text-xs text-red-600">Confira o valor: o máximo é {formatBRLShort(MAX_BILL)} por mês.</p>
                )}
              </div>

              <div className="grid grid-cols-[96px_1fr] gap-3">
                <div>
                  <label className={label} htmlFor="uf">
                    Estado
                  </label>
                  <select
                    id="uf"
                    className={input}
                    value={uf}
                    onChange={(e) => {
                      setUf(e.target.value);
                      setCity("");
                    }}
                    autoComplete="address-level1"
                  >
                    <option value="">--</option>
                    {UFS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <CityPicker
                  key={`${uf}-${cityVersion}`}
                  uf={uf}
                  value={city}
                  onChange={setCity}
                  labelClass={label}
                  inputClass={input}
                />
              </div>

              <div>
                <span className={label}>Tipo de imóvel</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PROPERTY_TYPES.map((t) => {
                    const Icon = PROPERTY_ICONS[t];
                    const active = propertyType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPropertyType(t)}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 px-2 py-3 text-sm font-medium transition ${
                          active
                            ? "border-[var(--brand)] bg-slate-50 text-slate-900"
                            : "border-slate-100 text-slate-500 hover:border-slate-200"
                        }`}
                      >
                        <Icon className="h-5 w-5" style={active ? { color: brand } : undefined} />
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className={label}>Tipo de telhado</span>
                <div className="flex flex-wrap gap-2">
                  {ROOF_TYPES.map((t) => {
                    const active = roofType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setRoofType(t)}
                        className={`rounded-full border-2 px-4 py-2 text-sm font-medium transition ${
                          active
                            ? "border-[var(--brand)] bg-slate-50 text-slate-900"
                            : "border-slate-100 text-slate-500 hover:border-slate-200"
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={!step1Valid}
                onClick={() => {
                  setError(null);
                  setStep(2);
                }}
                className={primaryBtn}
                style={{ backgroundColor: brand, color: brandText }}
              >
                Continuar <ArrowRight className="h-5 w-5" />
              </button>
              {!step1Valid && (
                <p className="-mt-3 text-center text-xs text-slate-500">
                  Preencha o valor da conta e escolha o estado e a cidade.
                </p>
              )}
            </section>
          )}

          {/* PASSO 2 */}
          {step === 2 && (
            <section className="animate-fade-up space-y-5 rounded-3xl bg-white p-5 shadow-xl shadow-slate-200/60 ring-1 ring-slate-100 sm:p-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Passo 2 de 3</p>
                <h2 className="text-lg font-bold text-slate-900">Para onde enviamos o seu resultado?</h2>
                <p className="mt-1 text-sm text-slate-500">
                  O resultado aparece na próxima tela, com a economia, o preço e as parcelas.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  goToResult();
                }}
                className="space-y-4"
              >
                <div>
                  <label className={label}>Seu nome</label>
                  <input
                    aria-label="Seu nome"
                    className={input}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nome e sobrenome"
                    autoComplete="name"
                    required
                  />
                  {name.trim().length >= 2 && !nameOk && (
                    <p className="mt-1.5 text-sm text-red-700">Use só letras no nome.</p>
                  )}
                </div>
                <div>
                  <label className={label}>WhatsApp</label>
                  <input
                    aria-label="WhatsApp"
                    className={input}
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                    placeholder="(11) 91234-5678"
                    inputMode="tel"
                    autoComplete="tel-national"
                    required
                  />
                  {phoneDigits.length >= 10 && !phoneOk && (
                    <p className="mt-1.5 text-sm text-red-700">Confira o número e o DDD.</p>
                  )}
                </div>

                {/* Honeypot: invisível para humanos */}
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="absolute -left-[9999px] h-0 w-0 opacity-0"
                  aria-hidden="true"
                  name="website"
                />

                {error && (
                  <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!step2Valid || saving}
                  className={primaryBtn}
                  style={{ backgroundColor: brand, color: brandText }}
                >
                  {saving ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Zap className="h-5 w-5" />}
                  Ver minha economia
                </button>

                <p className="text-center text-sm leading-relaxed text-slate-600">
                  <Lock className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />A {profile.company_name} recebe estes
                  dados para falar com você.{" "}
                  <a href="/privacidade" target="_blank" className="font-medium underline underline-offset-2">
                    Como usamos seus dados
                  </a>
                </p>
              </form>

              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800"
              >
                <ArrowLeft className="h-4 w-4" /> Voltar
              </button>
            </section>
          )}

          {/* PASSO 3 — RESULTADO */}
          {step === 3 && (
            <section className="animate-fade-up space-y-4">
              <div className="rounded-3xl bg-white p-6 text-center shadow-xl shadow-slate-200/60 ring-1 ring-slate-100">
                <p className="text-sm font-medium text-slate-500">
                  {name.trim().split(" ")[0]}, sua economia estimada é de
                </p>
                <p className="mt-1 text-5xl font-extrabold tracking-tight text-emerald-700">
                  {formatBRL(result.monthlySavings)}
                  <span className="text-lg font-semibold text-slate-500">/mês</span>
                </p>
                <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
                  <TrendingUp className="h-4 w-4" />
                  {formatBRLShort(result.savings25y)} em 25 anos
                </div>
              </div>

              {notSaved && profile.whatsapp && (
                <div role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
                  <p>
                    Seus dados não chegaram à {profile.company_name}. Para receber o contato, mande a simulação pelo
                    WhatsApp.
                  </p>
                  <a
                    href={whatsappLink(profile.whatsapp, whatsappSummary)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800"
                  >
                    <MessageCircle className="h-5 w-5" /> Enviar pelo WhatsApp
                  </a>
                </div>
              )}

              <SavingsDetails result={result} tariffKwh={params.tariffKwh} />

              <div className="grid grid-cols-2 gap-3">
                <ResultCard
                  icon={LayoutGrid}
                  label="Sistema"
                  value={`${result.panelsCount} placas`}
                  sub={`${formatNumber(result.systemKwp)} kWp, gera ${formatNumber(result.monthlyGenerationKwh, 0)} kWh por mês`}
                  brand={brand}
                />
                <ResultCard
                  icon={PiggyBank}
                  label="Investimento à vista"
                  value={formatBRLShort(result.estimatedPrice)}
                  sub="estimado"
                  brand={brand}
                />
                <ResultCard
                  icon={CreditCard}
                  label="Parcela a partir de"
                  value={formatBRL(result.installmentValue)}
                  sub={`em ${result.installments}x no cartão`}
                  brand={brand}
                />
                <ResultCard
                  icon={CalendarClock}
                  label="Retorno do investimento"
                  value={result.paybackYears ? `${formatNumber(result.paybackYears, 1)} anos` : "—"}
                  sub="pagando à vista"
                  brand={brand}
                />
              </div>

              {result.installmentOptions.length > 1 && (
                <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-100">
                  <p className="text-sm font-semibold text-slate-700">Escolha o prazo do financiamento</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {displayInstallments(result.installmentOptions).map((o) => (
                      <div key={o.months} className="rounded-xl bg-slate-50 px-3 py-2 text-center">
                        <p className="text-xs text-slate-500">{o.months}x</p>
                        <p className="text-sm font-bold text-slate-900">{formatBRL(o.value)}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Parcelas estimadas no cartão ou financiamento. Fale com a {profile.company_name} para as condições.
                  </p>
                </div>
              )}

              <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100">
                <TreePine className="h-8 w-8 shrink-0 text-emerald-600" />
                <p className="text-sm text-emerald-800">
                  Em 25 anos, evita {formatNumber(result.co2Tons25y, 1)} toneladas de CO2, o mesmo que cerca de{" "}
                  <strong>{result.treesEquivalent} árvores</strong>.
                </p>
              </div>

              <p className="rounded-2xl bg-white p-4 text-sm leading-relaxed text-slate-600 ring-1 ring-slate-100">
                <strong>Se financiar tudo:</strong> parcela de {formatBRL(result.installmentValue)} + conta de{" "}
                {formatBRL(result.billWithSolar)} ={" "}
                <strong>{formatBRL(result.installmentValue + result.billWithSolar)} por mês</strong> em{" "}
                {result.startYear}. Hoje você paga {formatBRL(bill)}. Total do financiamento:{" "}
                {formatBRLShort(result.financedTotal)} em {result.installments} meses.
              </p>

              {error && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={proposalLoading || printRequested}
                  className={primaryBtn}
                  style={{ backgroundColor: brand, color: brandText }}
                >
                  {proposalLoading ? (
                    <LoaderCircle className="h-5 w-5 animate-spin" />
                  ) : (
                    <FileDown className="h-5 w-5" />
                  )}
                  {proposalLoading ? "Preparando o PDF..." : "Baixar estimativa em PDF"}
                </button>
                {profile.whatsapp && (
                  <a
                    href={whatsappLink(profile.whatsapp, whatsappSummary)}
                    target="_blank"
                    rel="noreferrer"
                    className={`${primaryBtn} bg-emerald-700 text-white hover:bg-emerald-800`}
                  >
                    <MessageCircle className="h-5 w-5" />
                    Falar com {consultant} no WhatsApp
                  </a>
                )}
                <ChatWidget
                  slug={profile.slug}
                  companyName={profile.company_name}
                  consultantName={profile.consultant_name}
                  brand={brand}
                  brandText={brandText}
                  simulation={simulationPayload}
                />
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="flex w-full items-center justify-center gap-2 py-2 text-sm font-medium text-slate-500 hover:text-slate-800"
                >
                  <RotateCcw className="h-4 w-4" /> Refazer simulação
                </button>
              </div>

              <p className="px-2 text-center text-xs leading-relaxed text-slate-600">
                Estimativa com tarifa de {formatBRL(params.tariffKwh)} por kWh e geração de{" "}
                {formatNumber(params.generationKwhPerKwp, 0)} kWh por kWp ao mês
                {generation ? ` em ${city} (dados de sol da NASA POWER)` : ""}, reajuste de tarifa de 6% ao ano e
                degradação de 0,5% ao ano. Vale para ligação em baixa tensão e não inclui iluminação pública nem
                bandeira tarifária. A proposta final depende de visita técnica.
              </p>
            </section>
          )}
          <footer className="mt-8 flex flex-wrap justify-center gap-x-5 text-sm text-slate-600">
            <a href="/privacidade" target="_blank" className="inline-flex min-h-11 items-center hover:underline">
              Privacidade
            </a>
            <a href="/" target="_blank" className="inline-flex min-h-11 items-center hover:underline">
              Feito com Helivo
            </a>
          </footer>
        </main>
      </div>

      {/* Versão de impressão (só aparece no PDF) */}
      {step === 3 && proposalText && (
        <ProposalPrint
          profile={profile}
          clientName={name.trim()}
          clientPhone={phone}
          city={city.trim()}
          state={uf}
          propertyType={propertyType}
          roofType={roofType}
          billValue={bill}
          result={result}
          text={proposalText}
          tariffKwh={params.tariffKwh}
        />
      )}
    </div>
  );
}

function ResultCard({
  icon: Icon,
  label,
  value,
  sub,
  brand,
}: {
  icon: typeof Zap;
  label: string;
  value: string;
  sub?: string;
  brand: string;
}) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <span
        className="mb-2 grid h-9 w-9 place-items-center rounded-xl"
        style={{ backgroundColor: `${brand}1a`, color: brand }}
      >
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-bold leading-tight text-slate-900">{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}
