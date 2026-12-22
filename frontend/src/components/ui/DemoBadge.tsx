import Icon from "@/components/ui/Icon";

/** Selo honesto para dado simulado/demonstração exibido na tela. */
export default function DemoBadge({ label = "Dados de demonstração" }: { label?: string }) {
  return (
    <span
      title="Estes dados são simulados para demonstração e não vêm de rastreador ou sensor real."
      className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-400"
    >
      <Icon name="info" className="text-[11px]" />
      {label}
    </span>
  );
}
