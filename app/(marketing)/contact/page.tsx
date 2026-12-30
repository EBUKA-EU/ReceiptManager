// =============================================================================
// CONTACT PAGE
// =============================================================================
// A contact form for visitors to reach out.
// Includes a 5-minute cooldown enforced server-side (429 + retryAfterMs).
// Success toast auto-dismisses after 3 seconds.
// =============================================================================

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CONTACT_MESSAGE_MAX_LENGTH } from '@/lib/contact';

/** Key used to persist the cooldown deadline in localStorage. */
const COOLDOWN_STORAGE_KEY = 'contact_cooldown_until';

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    message: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /** Start (or restart) the countdown timer from a deadline timestamp. */
  const startCooldownTimer = useCallback((deadlineMs: number) => {
    if (timerRef.current) clearInterval(timerRef.current);

    const tick = () => {
      const remaining = Math.max(0, deadlineMs - Date.now());
      setCooldownRemaining(remaining);
      if (remaining <= 0 && timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };

    tick();
    timerRef.current = setInterval(tick, 1000);
  }, []);

  /** Restore cooldown state from localStorage on mount. */
  useEffect(() => {
    try {
      const stored = localStorage.getItem(COOLDOWN_STORAGE_KEY);
      if (stored) {
        const deadline = Number(stored);
        if (deadline > Date.now()) {
          startCooldownTimer(deadline);
        } else {
          localStorage.removeItem(COOLDOWN_STORAGE_KEY);
        }
      }
    } catch {
      // localStorage unavailable — cooldown resets on reload for this session.
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startCooldownTimer]);

  const isCoolingDown = cooldownRemaining > 0;
  const isTooLong = formData.message.length > CONTACT_MESSAGE_MAX_LENGTH;

  /** Format remaining ms as "M:SS". */
  const formatRemaining = (ms: number) => {
    const totalSeconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isCoolingDown) {
      toast.warning(
        `Please wait ${formatRemaining(cooldownRemaining)} before sending another message.`
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const payload = (await response.json()) as {
        message?: string;
        error?: string;
        retryAfterMs?: number;
      };

      if (response.status === 429 && payload.retryAfterMs) {
        // Server enforced rate limit — start cooldown from the server value.
        const deadline = Date.now() + payload.retryAfterMs;
        try {
          localStorage.setItem(COOLDOWN_STORAGE_KEY, String(deadline));
        } catch {
          /* ignore */
        }
        startCooldownTimer(deadline);
        toast.warning(
          `Please wait ${formatRemaining(payload.retryAfterMs)} before sending another message.`
        );
        return;
      }

      if (!response.ok) {
        setErrorMessage(payload.message ?? payload.error ?? 'Failed to submit message.');
        return;
      }

      // Success — show toast for 3 seconds, clear the form, and mirror any
      // server-provided cooldown duration instead of hard-coding one client-side.
      toast.success(payload.message ?? 'Message submitted successfully.', { duration: 3000 });
      setFormData({ name: '', email: '', message: '' });

      if (payload.retryAfterMs) {
        const deadline = Date.now() + payload.retryAfterMs;
        try {
          localStorage.setItem(COOLDOWN_STORAGE_KEY, String(deadline));
        } catch {
          /* ignore */
        }
        startCooldownTimer(deadline);
      }
    } catch {
      setErrorMessage('Network error while sending your message. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        {/* --- Header --- */}
        <div className="text-center">
          <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Get in Touch
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Have a question or want to learn more? Fill out the form below and we&apos;ll get back
            to you as soon as possible.
          </p>
        </div>

        {/* --- Contact Form --- */}
        <form onSubmit={handleSubmit} className="mt-12 space-y-6">
          {/* Name Field */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-foreground">
              Name
            </label>
            <input
              type="text"
              id="name"
              name="name"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="Your name"
            />
          </div>

          {/* Email Field */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-foreground">
              Email
            </label>
            <input
              type="email"
              id="email"
              name="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="you@example.com"
            />
          </div>

          {/* Message Field */}
          <div>
            <label htmlFor="message" className="block text-sm font-medium text-foreground">
              Message
            </label>
            <textarea
              id="message"
              name="message"
              required
              rows={5}
              aria-describedby="message-length"
              aria-invalid={isTooLong}
              value={formData.message}
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
              className="mt-2 block w-full rounded-lg border border-border bg-background px-4 py-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="How can we help you?"
            />
            {/* A counter instead of maxLength, which would cut off pasted text. */}
            <p
              id="message-length"
              className={`mt-2 text-xs ${isTooLong ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground'}`}
            >
              {formData.message.length.toLocaleString('en-CA')} /{' '}
              {CONTACT_MESSAGE_MAX_LENGTH.toLocaleString('en-CA')} characters
              {isTooLong && '. Please shorten your message to send it.'}
            </p>
          </div>

          {errorMessage && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
              {errorMessage}
            </p>
          )}

          {isCoolingDown && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
              You can send another message in {formatRemaining(cooldownRemaining)}.
            </p>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting || isCoolingDown || isTooLong}
            className="w-full rounded-lg bg-primary px-8 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting
              ? 'Sending...'
              : isCoolingDown
                ? `Wait ${formatRemaining(cooldownRemaining)}`
                : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
}
