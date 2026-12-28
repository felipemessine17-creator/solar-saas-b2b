"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import BillReader from "@/components/public/BillReader";
import CityPicker from "@/components/public/CityPicker";
import { isValidName, isValidPhoneBR } from "@/lib/contact";
import { formatPhoneBR, onlyDigits, parseMoney } from "@/lib/format";
import { MAX_BILL, PROPERTY_TYPES, ROOF_TYPES, UFS } from "@/lib/solar";
import type { Lead } from "@/lib/types";

const SOURCES = ["Indicação", "Telefone", "WhatsApp", "Instagram", "Loja ou visita", "Outro"];
const input =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-slate-500 focus:ring-4 focus:ring-slate-100";
const label = "mb-1 block text-sm font-medium text-slate-800";
const localPhone = (phone: string) => onlyDigits(phone).replace(/^55(?=\d{10,11}$)/, "");

interface Props {
  slug: string;
  leads: Lead[];
  aiEnabled: boolean;
  onAdded: (lead: Lead) => void;
  onClose: () => void;
}

export default function LeadForm({ slug, leads, aiEnabled, onAdded, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bill, setBill] = useState("");
  const [uf, setUf] = useState("");
  const [city, setCity] = useState("");
  const [cityKey, setCityKey] = useState(0);
  const [propertyType, setPropertyType] = useState<string>("Residencial");
  const [roofType, setRoofType] = useState<string>("Cerâmico");
  const [source, setSource] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const digits = onlyDigits(phone);
  const billValue = parseMoney(bill) || 0;
  const existing = digits.length >= 10 ? leads.find((l) => localPhone(l.whatsapp) === digits) : undefined;

  function close() {
    if ((name || phone || bill) && !window.confirm("Sair sem salvar este cliente?")) return;
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidName(name)) return setError("Confira o nome. Use só letras.");
    if (!isValidPhoneBR(digits)) return setError("Confira o WhatsApp com DDD.");
    if (billValue < 50) return setError("Informe a conta de luz, a partir de R$ 50.");
    if (billValue > MAX_BILL) return setError("Confira a conta de luz: o valor está alto demais.");
    if (!city) return setError("Escolha o estado e a cidade.");
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/leads/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, whatsapp: digits, billValue, state: uf, city, propertyType, roofType, source }),
      });
      const data = (await res.json().catch(() => ({}))) as { lead?: Lead; error?: string };
      if (!res.ok || !data.lead) return setError(data.error ?? "Não foi possível salvar agora. Tente de novo.");
      onAdded(data.lead);
    } catch {
      setError("Sem conexão. Confira a internet e tente de novo.");
    } finally {
      setSaving(false);
    }
  }

  const select = (text: string, value: string, set: (v: string) => void, options: readonly string[], empty?: string) => (
    <label className="block">
      <span className={label}>{text}</span>
      <select className={input} value={value} onChange={(e) => set(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="cadastro-titulo"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-white text-slate-900 backdrop:bg-slate-900/50 sm:m-auto sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-3xl"
    >
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 sm:px-6">
        <h2 id="cadastro-titulo" className="font-bold">
          Cadastrar cliente
        </h2>
        <button type="button" onClick={close} aria-label="Fechar" className="grid h-11 w-11 place-items-center rounded-full hover:bg-slate-100">
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={submit} onChange={() => setError(null)} className="space-y-4 p-4 sm:p-6">
        <label className="block">
          <span className={label}>Nome</span>
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </label>
        <div>
          <label className="block">
            <span className={label}>WhatsApp</span>
            <input
              className={input}
              value={phone}
              onChange={(e) => setPhone(formatPhoneBR(localPhone(e.target.value)))}
              inputMode="tel"
              placeholder="(11) 91234-5678"
              autoComplete="off"
            />
          </label>
          {existing && (
            <p role="status" className="mt-1.5 text-sm text-amber-800">
              Este número já é de {existing.name}. Ao salvar, você atualiza o cadastro em vez de criar outro.
            </p>
          )}
        </div>

        {aiEnabled && (
          <BillReader
            slug={slug}
            onRead={(r) => {
              setBill(String(r.billValue).replace(".", ","));
              if (r.state) {
                setUf(r.state);
                setCity(r.city);
                setCityKey((k) => k + 1);
              }
            }}
          />
        )}
        <label className="block">
          <span className={label}>Conta de luz por mês (R$)</span>
          <input
            className={input}
            value={bill}
            onChange={(e) => setBill(e.target.value.replace(/[^\d.,]/g, "").slice(0, 12))}
            inputMode="decimal"
            placeholder="Ex.: 450"
          />
        </label>

        <div className="grid grid-cols-[96px_1fr] gap-3">
          <label className="block">
            <span className={label}>Estado</span>
            <select
              className={input}
              value={uf}
              onChange={(e) => {
                setUf(e.target.value);
                setCity("");
              }}
            >
              <option value="">--</option>
              {UFS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <CityPicker key={`${uf}-${cityKey}`} uf={uf} value={city} onChange={setCity} labelClass={label} inputClass={input} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {select("Imóvel", propertyType, setPropertyType, PROPERTY_TYPES)}
          {select("Telhado", roofType, setRoofType, ROOF_TYPES)}
        </div>
        {select("De onde veio?", source, setSource, SOURCES, "Não informar")}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving && <LoaderCircle className="h-5 w-5 animate-spin" />} Salvar cliente
        </button>
      </form>
    </dialog>
  );
}
