import { cn } from '@/lib/utils';

type PageHeaderProps = {
  title: string;
  description?: string;
  children?: React.ReactNode; // right-side actions
  className?: string;
};

export default function PageHeader({ title, description, children, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 text-center sm:flex-row sm:items-start sm:justify-between sm:text-left',
        className
      )}
    >
      <div className="min-w-0 w-full sm:flex-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{title}</h1>
        {description && (
          <p className="mt-1 sm:mt-2 text-sm sm:text-base text-muted-foreground">{description}</p>
        )}
      </div>
      {children && (
        <div className="flex w-full shrink-0 justify-center sm:w-auto sm:justify-end">
          {children}
        </div>
      )}
    </div>
  );
}
