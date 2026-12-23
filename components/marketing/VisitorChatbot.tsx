'use client';

import ChatWidget from '@/components/chat/ChatWidget';

const STARTER_PROMPTS = [
  'What does Receipt Manager do?',
  'What is included in the Pro plan?',
  'How do I get started?',
];

export default function VisitorChatbot() {
  return (
    <ChatWidget
      title="Receipt Manager Assistant"
      endpoint="/api/ai/visitor-assistant"
      welcome="Hi! Ask me about Receipt Manager, pricing, or how to get started."
      starterPrompts={STARTER_PROMPTS}
      placeholder="Ask a question..."
    />
  );
}
