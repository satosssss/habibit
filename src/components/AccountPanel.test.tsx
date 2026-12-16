import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSession, signOut, signIn } = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(async () => undefined),
  signIn: vi.fn(async () => undefined),
}));
vi.mock('next-auth/react', () => ({ getSession, signOut, signIn }));

import { clearAll, getProfile, saveProfile } from '@/lib/repo';
import { AccountPanel } from './AccountPanel';

beforeEach(async () => {
  await clearAll();
  signOut.mockClear();
  signIn.mockClear();
  getSession.mockResolvedValue({
    user: { name: 'Ada Lovelace', email: 'ada@example.com', image: null },
  });
});

describe('AccountPanel (account spec R1 / D4)', () => {
  it('shows only name and email from the session', async () => {
    render(<AccountPanel />);
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.queryByText(/locale/i)).not.toBeInTheDocument();
  });

  it('warns when a different Google account signs in on this device', async () => {
    await saveProfile({ accountEmail: 'grace@example.com' }, 1_000);
    render(<AccountPanel />);
    expect(await screen.findByText(/grace@example.com/)).toBeInTheDocument();
    expect(screen.getAllByText(/ada@example.com/).length).toBeGreaterThan(0);
    expect(screen.getByText(/shares one set of data/i)).toBeInTheDocument();
  });

  it('stays quiet when the same account returns', async () => {
    await saveProfile({ accountEmail: 'ada@example.com' }, 1_000);
    render(<AccountPanel />);
    await screen.findByText('ada@example.com');
    expect(screen.queryByText(/shares one set of data/i)).not.toBeInTheDocument();
  });

  it('signs out back to /login and says the data stays', async () => {
    render(<AccountPanel />);
    const button = await screen.findByRole('button', { name: /sign out/i });
    fireEvent.click(button);
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/login' }));
    expect(screen.getByText(/leaves your habits on this device/i)).toBeInTheDocument();
  });

  it('sign-out leaves the offline page cache and the habit data alone (optional sign-in spec O5)', async () => {
    const del = vi.fn(async () => true);
    vi.stubGlobal('caches', { delete: del });
    await saveProfile({ accountEmail: 'ada@example.com' }, 1_000);
    render(<AccountPanel />);
    fireEvent.click(await screen.findByRole('button', { name: /sign out/i }));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(del).not.toHaveBeenCalled();
    expect(await getProfile()).not.toBeNull();
    vi.unstubAllGlobals();
  });
  it('records the account on a profile that was created without one (O4)', async () => {
    await saveProfile({ accountEmail: null }, 1_000);
    render(<AccountPanel />);
    await screen.findByText('ada@example.com');
    await waitFor(async () => expect((await getProfile())?.accountEmail).toBe('ada@example.com'));
    expect(screen.queryByText(/shares one set of data/i)).not.toBeInTheDocument();
  });
  it('does not create a profile just because someone signed in', async () => {
    render(<AccountPanel />);
    await screen.findByText('ada@example.com');
    expect(await getProfile()).toBeNull();
  });
  describe('signed out (optional sign-in spec O3)', () => {
    beforeEach(() => {
      getSession.mockResolvedValue(null);
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    });
    it('says the app works without an account and shows no Sign out button', async () => {
      render(<AccountPanel />);
      expect(await screen.findByText(/without an account/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument();
    });
    it('offers Google sign-in that returns to Settings', async () => {
      render(<AccountPanel />);
      fireEvent.click(await screen.findByRole('button', { name: /sign in with google/i }));
      await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/settings' }));
    });
    it('offline: explains it needs a connection and does not call signIn', async () => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      render(<AccountPanel />);
      fireEvent.click(await screen.findByRole('button', { name: /sign in with google/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/offline/i);
      expect(signIn).not.toHaveBeenCalled();
    });
    it('shows a retryable message when starting sign-in fails', async () => {
      signIn.mockRejectedValueOnce(new Error('boom'));
      render(<AccountPanel />);
      fireEvent.click(await screen.findByRole('button', { name: /sign in with google/i }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/could not start/i);
      expect(screen.getByRole('button', { name: /sign in with google/i })).toBeEnabled();
    });
    it('never writes to the profile', async () => {
      await saveProfile({ accountEmail: 'grace@example.com' }, 1_000);
      render(<AccountPanel />);
      await screen.findByText(/without an account/i);
      expect((await getProfile())?.accountEmail).toBe('grace@example.com');
    });
  });
});
