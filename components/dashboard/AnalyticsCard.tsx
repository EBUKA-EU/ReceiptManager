import { cn } from '@/lib/utils';

type AnalyticsCardProps = {
  label: string;
  value: string | number;
  note?: string;
  className?: string;
};

export default function AnalyticsCard({ label, value, note, className }: AnalyticsCardProps) {
  return (
    <div className={cn('rounded-xl border border-border bg-background p-6', className)}>
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-bold text-foreground">{value}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
