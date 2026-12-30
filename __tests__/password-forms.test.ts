import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// A form without method="post" puts its fields in the page address when the
// browser submits it before JavaScript has loaded, passwords included.
const files = ['app', 'components'].flatMap((folder) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => path.join(folder, name).replaceAll('\\', '/'))
);

const passwordFiles = files.filter((file) =>
  /type=("password"|\{[^}]*'password')/.test(fs.readFileSync(file, 'utf8'))
);

describe('forms with a password field', () => {
  it('finds the known password forms', () => {
    expect(passwordFiles).toEqual(
      expect.arrayContaining([
        'app/(auth)/login/page.tsx',
        'app/(auth)/reset-password/page.tsx',
        'app/(auth)/signup/page.tsx',
        'components/profile/CriticalAccountActions.tsx',
      ])
    );
  });

  it.each(passwordFiles)('%s never sends the password in the URL', (file) => {
    const forms = fs.readFileSync(file, 'utf8').match(/<form\b[^>]*/g) ?? [];

    expect(forms.length).toBeGreaterThan(0);
    for (const form of forms) expect(form).toContain('method="post"');
  });
});
