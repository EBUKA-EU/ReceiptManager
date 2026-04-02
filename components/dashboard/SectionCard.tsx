import { cn } from '@/lib/utils';

type SectionCardProps = {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  /** Adds an accent border to distinguish owner-only sections */
  accent?: boolean;
};

export default function SectionCard({
  title,
  description,
  children,
  className,
  accent = false,
}: SectionCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-background p-4 sm:p-6',
        accent ? 'border-2 border-primary/30 bg-primary/5' : 'border-border',
        className
      )}
    >
      <div className="mb-4 text-center sm:text-left">
        <h2 className="text-lg sm:text-xl font-semibold text-foreground">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}
