'use client';

import { useState } from 'react';
import { Bot, Loader2, MessageCircleMore, SendHorizonal, Sparkles, User2, X } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type Props = {
  userLabel: string;
};

const STARTER_PROMPTS = [
  'Summarize my recent spending trend.',
  'What is my top spending category right now?',
  'How close am I to my plan usage limit?',
];

export default function DashboardAssistantChatbot({ userLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: `I can help you interpret your dashboard data, ${userLabel}. Ask about spending, receipt activity, or billing usage.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitMessage(message: string) {
    const trimmed = message.trim();
    if (!trimmed || loading) return;

    const nextMessages = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/ai/dashboard-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: trimmed,
          history: nextMessages,
        }),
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
        {
          role: 'assistant',
          content: payload.answer ?? 'I could not generate a response.',
        },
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
    <>
      <div className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
        {open && (
          <section className="mb-3 flex h-[min(90vh,58rem)] w-[min(38rem,calc(100vw-1rem))] min-h-0 flex-col overflow-hidden rounded-[1.75rem] border border-border bg-background/95 shadow-2xl backdrop-blur sm:mb-4 sm:w-[min(40rem,calc(100vw-2rem))]">
            <div className="relative overflow-hidden border-b border-border bg-gradient-to-br from-primary/18 via-background to-muted/40 px-5 py-3.5">
              <div className="pointer-events-none absolute right-0 top-0 h-24 w-24 rounded-full bg-primary/15 blur-2xl" />
              <div className="flex items-start justify-between gap-3">
                <div className="relative">
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Dashboard Assistant
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-foreground">
                    Ask about your dashboard
                  </h2>
                  <p className="mt-1 pr-4 text-sm leading-5 text-muted-foreground">
                    Server-side assistant for spending, receipts, and billing usage.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-border bg-background/85 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Close assistant"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-b border-border bg-muted/10 px-4 py-2.5">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Quick prompts
                </p>
                <div className="flex flex-wrap gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => submitMessage(prompt)}
                      disabled={loading}
                      className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-[1.45] space-y-3 overflow-y-auto bg-background px-4 py-4">
              {messages.map((message, index) => (
                <article
                  key={`${message.role}-${index}`}
                  className={`max-w-[92%] rounded-2xl border px-4 py-3 sm:max-w-[85%] ${
                    message.role === 'assistant'
                      ? 'mr-auto border-border bg-muted/30'
                      : 'ml-auto border-primary/20 bg-primary/10'
                  }`}
                >
                  <div className="mb-2 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {message.role === 'assistant' ? (
                      <>
                        <Bot className="h-3.5 w-3.5 text-primary" />
                        Assistant
                      </>
                    ) : (
                      <>
                        <User2 className="h-3.5 w-3.5 text-primary" />
                        You
                      </>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">
                    {message.content}
                  </p>
                </article>
              ))}

              {loading && (
                <div className="flex items-center gap-2 rounded-2xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking through your dashboard data...
                </div>
              )}
            </div>

            <div className="border-t border-border bg-background px-4 py-3">
              <div className="space-y-3">
                <Textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about receipts, spending, or plan usage..."
                  className="min-h-16 border border-border bg-background"
                />

                {error && (
                  <p className="rounded-xl border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">
                    Answers are limited to your dashboard snapshot.
                  </p>
                  <button
                    type="button"
                    onClick={() => submitMessage(input)}
                    disabled={loading || !input.trim()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <SendHorizonal className="h-4 w-4" />
                    Send
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="group inline-flex h-14 items-center gap-3 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xl transition-all hover:bg-primary/90 sm:h-16 sm:px-5"
          aria-expanded={open}
          aria-label={open ? 'Close dashboard assistant' : 'Open dashboard assistant'}
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-foreground/15">
            {open ? <X className="h-4 w-4" /> : <MessageCircleMore className="h-4 w-4" />}
          </span>
          <span className="hidden sm:inline">{open ? 'Close Assistant' : 'Ask Assistant'}</span>
        </button>
      </div>
    </>
  );
}
