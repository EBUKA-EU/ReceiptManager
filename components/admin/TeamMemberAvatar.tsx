'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  name: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'fill';
  className?: string;
};

const SIZE_CLASSES = {
  sm: 'h-10 w-10 text-sm',
  md: 'h-20 w-20 text-2xl',
  lg: 'h-24 w-24 text-3xl',
  xl: 'h-36 w-36 text-4xl',
  fill: 'h-full w-full text-5xl',
};

export default function TeamMemberAvatar({ name, avatarUrl, size = 'md', className }: Props) {
  const [imgError, setImgError] = useState(false);
  const initial = name?.trim().charAt(0).toUpperCase() || '?';
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl && !imgError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={`${name}'s avatar`}
        onError={() => setImgError(true)}
        className={cn(sizeClass, 'rounded-full object-cover ring-2 ring-border', className)}
      />
    );
  }

  return (
    <div
      className={cn(
        sizeClass,
        'flex items-center justify-center rounded-full bg-primary/10 font-semibold text-primary ring-2 ring-border',
        className
      )}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
