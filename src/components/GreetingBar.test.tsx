import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll, saveProfile } from '@/lib/repo';
import { GreetingBar } from './GreetingBar';

beforeEach(async () => {
  await clearAll();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 5, 10, 8, 30));       // 08:30 local: morning
});
afterEach(() => { vi.useRealTimers(); });

describe('GreetingBar', () => {
  it('renders nothing until the person has a name', async () => {
    await saveProfile({ identity: { displayName: '' } }, 1_000);
    const { container } = render(<GreetingBar />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it('greets by name as a large heading (UI refresh), with the avatar kept decorative', async () => {
    await saveProfile({ identity: { displayName: 'Ada' } }, 1_000);
    render(<GreetingBar />);
    const heading = await waitFor(() => screen.getByRole('heading', { level: 2, name: 'Good morning, Ada' }));
    expect(heading.className).toContain('text-2xl');
    expect(heading.className).toContain('font-extrabold');
    expect(document.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });
});
