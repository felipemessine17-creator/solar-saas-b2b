"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { cityKey, searchCities } from "@/lib/city-search";

interface Props {
  uf: string;
  /** Nome oficial da cidade escolhida, ou "" enquanto não houver escolha válida. */
  value: string;
  onChange: (city: string) => void;
  labelClass: string;
  inputClass: string;
}

/** Campo de cidade que só aceita municípios do estado escolhido. */
export default function CityPicker({ uf, value, onChange, labelClass, inputClass }: Props) {
  const [text, setText] = useState(value);
  const [cities, setCities] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!uf) return;
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/cidades/${uf}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((list: string[]) => {
        setCities(list);
        // Distrito Federal: só existe uma opção
        if (list.length === 1) {
          setText(list[0]);
          onChange(list[0]);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
    // onChange fica de fora: só o estado escolhido deve buscar a lista de novo
  }, [uf, attempt]);

  const options = useMemo(() => (cities ? searchCities(cities, text) : []), [cities, text]);
  const showList = open && !value && options.length > 0;
  const notFound = Boolean(cities) && !value && text.trim() !== "" && (options.length === 0 || (touched && !open));

  function choose(city: string) {
    setText(city);
    onChange(city);
    setOpen(false);
  }

  function handleText(next: string) {
    setText(next);
    setActive(0);
    setOpen(true);
    if (value) onChange("");
  }

  function handleBlur() {
    setOpen(false);
    setTouched(true);
    // Digitou o nome certo e saiu do campo sem tocar na lista
    const exact = cities?.find((city) => cityKey(city) === cityKey(text));
    if (exact) choose(exact);
  }

  function handleKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative min-w-0">
      <label className={labelClass} htmlFor="cidade">
        Cidade
      </label>
      <div className="relative">
        <input
          id="cidade"
          className={`${inputClass} pr-10 disabled:bg-slate-50`}
          value={text}
          disabled={!uf || failed}
          onChange={(e) => handleText(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={handleBlur}
          onKeyDown={handleKey}
          placeholder={uf ? "Digite e escolha" : "Escolha o estado"}
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls="cidade-opcoes"
          aria-autocomplete="list"
          aria-activedescendant={showList ? `cidade-${active}` : undefined}
          aria-invalid={notFound}
          aria-describedby="cidade-aviso"
        />
        {value && <Check className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />}
      </div>

      {showList && (
        <ul
          id="cidade-opcoes"
          role="listbox"
          aria-label="Cidades"
          className="absolute inset-x-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-200"
        >
          {options.map((city, i) => (
            <li
              key={city}
              id={`cidade-${i}`}
              role="option"
              aria-selected={i === active}
              // Mantém o foco no campo: sem isto, sair do campo fecharia a lista antes do toque
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(city)}
              className={`flex min-h-11 cursor-pointer items-center px-4 text-base text-slate-800 ${
                i === active ? "bg-slate-100" : "hover:bg-slate-50"
              }`}
            >
              {city}
            </li>
          ))}
        </ul>
      )}

      <div id="cidade-aviso" aria-live="polite">
        {notFound && (
          <p className="mt-1.5 text-sm text-red-700">
            Não achamos essa cidade em {uf}. Se for bairro ou distrito, escolha o município.
          </p>
        )}
        {failed && (
          <p className="mt-1.5 text-sm text-red-700">
            Não deu para carregar as cidades.{" "}
            <button type="button" className="min-h-11 font-semibold underline" onClick={() => setAttempt((n) => n + 1)}>
              Tentar de novo
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
