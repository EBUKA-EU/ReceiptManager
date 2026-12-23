'use client';

import ChatWidget from '@/components/chat/ChatWidget';

type Props = {
  userLabel: string;
};

const STARTER_PROMPTS = [
  'Summarize my recent spending.',
  'What is my top category?',
  'How close am I to my upload limit?',
];

export default function DashboardAssistantChatbot({ userLabel }: Props) {
  return (
    <ChatWidget
      title="Dashboard Assistant"
      endpoint="/api/ai/dashboard-assistant"
      welcome={`Hi ${userLabel}! Ask me about your spending, receipts, or plan usage.`}
      starterPrompts={STARTER_PROMPTS}
      placeholder="Ask about your receipts..."
    />
  );
}
