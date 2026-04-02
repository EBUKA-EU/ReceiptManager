import { cn } from '@/lib/utils';

type AnalyticsCardProps = {
  label: string;
  value: string | number;
  note?: string;
  className?: string;
};

export default function AnalyticsCard({ label, value, note, className }: AnalyticsCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-background p-4 text-center sm:p-6 sm:text-left',
        className
      )}
    >
      <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
      <p className="mt-2 truncate text-2xl font-bold text-foreground sm:text-3xl">{value}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
