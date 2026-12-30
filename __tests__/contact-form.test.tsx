import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import ContactPage from '@/app/(marketing)/contact/page';
import { CONTACT_MESSAGE_MAX_LENGTH } from '@/lib/contact';

it('counts the message and blocks one that is too long, without cutting it', () => {
  render(<ContactPage />);
  const message = screen.getByLabelText('Message');
  const send = screen.getByRole('button', { name: 'Send Message' });

  fireEvent.change(message, { target: { value: 'x'.repeat(CONTACT_MESSAGE_MAX_LENGTH) } });
  expect(screen.getByText('2,000 / 2,000 characters')).toBeInTheDocument();
  expect(send).toBeEnabled();

  const tooLong = 'x'.repeat(CONTACT_MESSAGE_MAX_LENGTH + 1);
  fireEvent.change(message, { target: { value: tooLong } });
  expect(message).toHaveValue(tooLong);
  expect(message).toHaveAccessibleDescription(/2,001 .*shorten your message/);
  expect(send).toBeDisabled();
});
