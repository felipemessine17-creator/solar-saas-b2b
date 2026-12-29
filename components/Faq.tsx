"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Perguntas comuns com abertura suave: a resposta desliza para baixo
 * (grid 0fr -> 1fr) e a seta gira. Animação curta, só para dar movimento.
 */
export default function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
      {items.map(({ q, a }, i) => {
        const isOpen = openIndex === i;
        return (
          <div key={q}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : i)}
              className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 py-3 text-left text-lg font-semibold text-slate-900 transition-colors hover:text-slate-600"
            >
              {q}
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-300 ease-out ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            <div
              className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <p className="pb-5 leading-relaxed text-slate-600">{a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
