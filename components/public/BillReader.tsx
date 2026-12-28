"use client";

import { useRef, useState } from "react";
import { Camera, LoaderCircle } from "lucide-react";
import type { BillReading } from "@/lib/bill";
import { formatBRL } from "@/lib/format";

const MAX_SIDE = 2000;
const MAX_PDF = 4 * 1024 * 1024;

/** Reduz a foto no próprio aparelho: envia rápido e tira os dados de localização. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("foto"))), "image/jpeg", 0.85)
  );
}

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; text: string }
  | { kind: "done"; reading: BillReading };

/** Botão que lê a conta de luz por foto ou PDF e devolve os dados para conferir. */
export default function BillReader({ slug, onRead }: { slug: string; onRead: (reading: BillReading) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (isPdf && file.size > MAX_PDF) {
      setStatus({ kind: "error", text: "O PDF passa de 4 MB. Tire uma foto da conta." });
      return;
    }
    setStatus({ kind: "loading" });
    try {
      let upload: Blob = file;
      if (!isPdf) {
        try {
          upload = await shrinkPhoto(file);
        } catch {
          setStatus({ kind: "error", text: "Não deu para abrir essa foto. Tente outra ou digite o valor." });
          return;
        }
      }
      const body = new FormData();
      body.set("slug", slug);
      body.set("file", upload, isPdf ? "conta.pdf" : "conta.jpg");
      const res = await fetch("/api/ai/conta", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as BillReading & { error?: string };
      if (!res.ok) throw new Error(data.error);
      onRead(data);
      setStatus({ kind: "done", reading: data });
    } catch (e) {
      const text = e instanceof Error && e.message && e.name !== "TypeError" ? e.message : "";
      setStatus({ kind: "error", text: text || "Não deu para ler agora. Digite o valor." });
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  const loading = status.kind === "loading";
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={loading}
        onClick={() => input.current?.click()}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-70"
      >
        {loading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
        {loading ? "Lendo a conta..." : "Preencher com a foto da conta"}
      </button>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
        Foto ou PDF. Uma inteligência artificial lê a conta, e o arquivo não fica guardado aqui.
      </p>

      <div aria-live="polite">
        {status.kind === "error" && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{status.text}</p>
        )}
        {status.kind === "done" && (
          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {status.reading.basis === "media"
              ? `Usamos ${formatBRL(status.reading.billValue)}, a média de ${status.reading.months} meses (${status.reading.averageKwh} kWh), sem a iluminação pública.`
              : `Usamos ${formatBRL(status.reading.billValue)}, só desta conta. Se ela veio fora do normal, ajuste o valor.`}{" "}
            Confira antes de continuar.
          </p>
        )}
        {status.kind === "done" && status.reading.hasSolar && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Esta conta parece já ter energia solar. Nesse caso, a simulação não vale: fale direto com a empresa.
          </p>
        )}
      </div>
    </div>
  );
}
