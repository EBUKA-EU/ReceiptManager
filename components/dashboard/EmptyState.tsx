import { cn } from '@/lib/utils';

type EmptyStateProps = {
  message: string;
  description?: string;
  children?: React.ReactNode; // optional CTA button
  className?: string;
};

export default function EmptyState({ message, description, children, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-12 text-center', className)}>
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-2xl">
        📭
      </div>
      <p className="mt-4 text-base font-medium text-foreground">{message}</p>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
