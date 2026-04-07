'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Check, Loader2, Upload, X } from 'lucide-react';
import { PRESET_AVATARS } from '@/lib/avatars';

type AvatarUploadProps = {
  currentAvatarUrl: string | null;
  userInitials: string;
};

export default function AvatarUpload({ currentAvatarUrl, userInitials }: AvatarUploadProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [localAvatarUrl, setLocalAvatarUrl] = useState<string | null>(currentAvatarUrl);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(() => {
    const match = PRESET_AVATARS.find((p) => p.url === currentAvatarUrl);
    return match?.id ?? null;
  });

  const isLoading = isUploading || isPending;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccessMessage(null);

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
    if (!allowedTypes.has(file.type)) {
      setError('Invalid file type. Please upload a JPEG, PNG, GIF, or WEBP image.');
      event.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('File is too large. Maximum size is 2 MB.');
      event.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);

    setIsUploading(true);
    try {
      const res = await fetch('/api/account/avatar', { method: 'POST', body: formData });
      const data = (await res.json()) as { avatarUrl?: string; error?: string };

      if (!res.ok) {
        setError(data.error ?? 'Upload failed. Please try again.');
      } else {
        setLocalAvatarUrl(data.avatarUrl ?? null);
        setSelectedPresetId(null);
        setSuccessMessage('Profile photo updated successfully.');
        startTransition(() => router.refresh());
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  }

  async function handlePresetSelect(preset: { id: string; url: string }) {
    if (isLoading || localAvatarUrl === preset.url) return;

    setError(null);
    setSuccessMessage(null);
    setSelectedPresetId(preset.id);
    setIsUploading(true);

    try {
      const res = await fetch('/api/account/avatar', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarUrl: preset.url }),
      });
      const data = (await res.json()) as { avatarUrl?: string; error?: string };

      if (!res.ok) {
        setError(data.error ?? 'Failed to save avatar. Please try again.');
        setSelectedPresetId(null);
      } else {
        setLocalAvatarUrl(data.avatarUrl ?? preset.url);
        setSuccessMessage('Avatar updated successfully.');
        startTransition(() => router.refresh());
      }
    } catch {
      setError('An unexpected error occurred. Please try again.');
      setSelectedPresetId(null);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div id="avatar" className="space-y-6">
      {/* Current avatar with upload trigger */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-shrink-0 self-start">
          <div className="relative h-20 w-20 overflow-hidden rounded-full border-2 border-border bg-muted">
            {localAvatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={localAvatarUrl}
                alt="Your current avatar"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-muted-foreground">
                {userInitials}
              </div>
            )}
            {isLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed"
            aria-label="Upload a new profile photo"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            className="sr-only"
            aria-label="Profile photo file input"
            onChange={handleFileChange}
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Profile photo</p>
          <p className="text-xs text-muted-foreground">JPEG, PNG, GIF or WEBP · Max 2 MB</p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            Upload photo
          </button>
        </div>
      </div>

      {/* Status messages */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <X className="mt-0.5 h-4 w-4 flex-shrink-0" />
          {error}
        </div>
      )}
      {successMessage && !error && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-400"
        >
          <Check className="h-4 w-4 flex-shrink-0" />
          {successMessage}
        </div>
      )}

      {/* Preset avatar grid */}
      <div>
        <p className="mb-3 text-sm font-medium text-foreground">Or choose a preset avatar</p>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
          {PRESET_AVATARS.map((preset) => {
            const isSelected = localAvatarUrl === preset.url;
            const isSaving = selectedPresetId === preset.id && isLoading;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetSelect(preset)}
                disabled={isLoading}
                aria-label={`Select preset avatar ${preset.id.replace('preset-', '')}`}
                aria-pressed={isSelected}
                className={`relative aspect-square overflow-hidden rounded-full border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? 'border-primary ring-2 ring-primary ring-offset-1'
                    : 'border-border hover:border-primary/60'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preset.url} alt="" aria-hidden="true" className="h-full w-full" />
                {isSaving && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Loader2 className="h-3 w-3 animate-spin text-white" />
                  </div>
                )}
                {isSelected && !isSaving && (
                  <div className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary">
                    <Check className="h-2.5 w-2.5 text-primary-foreground" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
