'use client';

import { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircleMore, SendHorizonal, X } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

export type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type Props = {
  /** Shown in the header and on the open button's label. */
  title: string;
  /** API route that answers { message, history } with { answer }. */
  endpoint: string;
  welcome: string;
  starterPrompts: string[];
  placeholder: string;
};

/** Floating chat window shared by the visitor and dashboard assistants. */
export default function ChatWidget({
  title,
  endpoint,
  welcome,
  starterPrompts,
  placeholder,
}: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: welcome },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const hasAsked = messages.some((message) => message.role === 'user');

  // Keep the newest message (or the thinking indicator) in view.
  useEffect(() => {
    const area = scrollRef.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [messages, loading, error, open]);

  async function submitMessage(message: string) {
    const trimmed = message.trim();
    if (!trimmed || loading) return;

    const nextMessages = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, history: nextMessages }),
      });

      const payload = (await response.json()) as {
        answer?: string;
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.message ?? payload.error ?? 'Assistant request failed.');
      }

      setMessages((current) => [
        ...current,
        { role: 'assistant', content: payload.answer ?? 'I could not generate a response.' },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitMessage(input);
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end sm:bottom-6 sm:right-6">
      {open && (
        <section
          aria-label={title}
          className="mb-3 flex h-[min(70vh,36rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10">
                <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-foreground">{title}</h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={`Close ${title}`}
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div
            ref={scrollRef}
            aria-live="polite"
            className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3"
          >
            {messages.map((message, index) => (
              <p
                key={`${message.role}-${index}`}
                className={`w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-6 ${
                  message.role === 'assistant'
                    ? 'mr-auto rounded-bl-sm bg-muted text-foreground'
                    : 'ml-auto rounded-br-sm bg-primary text-primary-foreground'
                }`}
              >
                <span className="sr-only">
                  {message.role === 'assistant' ? 'Assistant: ' : 'You: '}
                </span>
                {message.content}
              </p>
            ))}

            {!hasAsked && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => submitMessage(prompt)}
                    disabled={loading}
                    className="rounded-full border border-border bg-background px-3 py-1 text-left text-xs text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <p
                role="status"
                className="mr-auto inline-flex items-center gap-1 rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm text-muted-foreground"
              >
                <span>Thinking</span>
                <span className="inline-flex gap-0.5" aria-hidden="true">
                  <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
                  <span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
                  <span className="h-1 w-1 animate-bounce rounded-full bg-current" />
                </span>
              </p>
            )}

            {error && (
              <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-end gap-2 border-t border-border p-2">
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              aria-label="Your question"
              rows={1}
              className="max-h-32 min-h-10 rounded-xl border border-border bg-background px-3 py-2"
            />
            <button
              type="button"
              onClick={() => submitMessage(input)}
              disabled={loading || !input.trim()}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send"
            >
              <SendHorizonal className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xl transition-colors hover:bg-primary/90"
        aria-expanded={open}
        aria-label={open ? `Close ${title}` : `Open ${title}`}
      >
        {open ? <X className="h-4 w-4" /> : <MessageCircleMore className="h-4 w-4" />}
        <span className="hidden sm:inline">{open ? 'Close' : 'Ask Assistant'}</span>
      </button>
    </div>
  );
}
