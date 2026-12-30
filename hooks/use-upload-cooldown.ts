'use client';

import { useCallback, useEffect, useState } from 'react';

/** Counts down the wait between receipt uploads. The server enforces it. */
export function useUploadCooldown() {
  /**
   * When the cooldown ends (epoch ms), or null when not limited. Counting down
   * to a fixed time keeps the timer accurate, and the server is asked for it on
   * mount, so leaving the page and returning does not reset it.
   */
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const startCooldown = useCallback((retryAfterMs: number) => {
    if (retryAfterMs <= 0) return;
    const current = Date.now();
    setNow(current);
    setCooldownEndsAt(current + retryAfterMs);
  }, []);

  // Restore any cooldown still running from an earlier upload.
  useEffect(() => {
    let cancelled = false;

    fetch('/api/receipts/cooldown', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ retry_after_ms?: number }>) : null))
      .then((payload) => {
        if (!cancelled && typeof payload?.retry_after_ms === 'number') {
          startCooldown(payload.retry_after_ms);
        }
      })
      .catch(() => {
        // The server still enforces the cooldown; the timer is only a hint.
      });

    return () => {
      cancelled = true;
    };
  }, [startCooldown]);

  // Tick once a second while a cooldown is running.
  useEffect(() => {
    if (cooldownEndsAt === null) return;

    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cooldownEndsAt) setCooldownEndsAt(null);
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldownEndsAt]);

  const secondsLeft =
    cooldownEndsAt === null ? 0 : Math.max(0, Math.ceil((cooldownEndsAt - now) / 1000));

  return { secondsLeft, startCooldown };
}
