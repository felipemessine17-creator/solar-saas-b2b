import { Sun } from "lucide-react";

export default function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`flex items-center gap-2.5 text-lg font-bold tracking-tight ${light ? "text-white" : "text-slate-900"}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-400 text-slate-900">
        <Sun className="h-5 w-5" />
      </span>
      Helivo
    </span>
  );
}
