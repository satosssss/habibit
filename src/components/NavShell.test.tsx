import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NavShell } from './NavShell';

const { pathname } = vi.hoisted(() => ({ pathname: vi.fn(() => '/home') }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname() }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

const fab = () => document.querySelector('a[aria-label="Add a habit"][href="/add-habit"]');

describe('NavShell (slice E R1)', () => {
  beforeEach(() => pathname.mockReturnValue('/home'));

  it('renders all five destinations in both nav variants', () => {
    render(<NavShell><main>content</main></NavShell>);
    for (const [name, href] of [
      ['Home', '/home'], ['Habits', '/habits'], ['Calendar', '/calendar'],
      ['Insights', '/insights'], ['Settings', '/settings'],
    ] as const) {
      const links = screen.getAllByRole('link', { name });
      expect(links).toHaveLength(2);                    // sidebar + bottom bar
      for (const l of links) expect(l).toHaveAttribute('href', href);
    }
  });

  it('offers Add habit from the desktop sidebar (not as a tab)', () => {
    render(<NavShell><main>c</main></NavShell>);
    const adds = screen.getAllByRole('link', { name: 'Add habit' });  // FAB says "Add a habit"
    expect(adds).toHaveLength(1);
    expect(adds[0]).toHaveAttribute('href', '/add-habit');
  });

  it('lights Home on /home', () => {
    render(<NavShell><main>c</main></NavShell>);
    for (const l of screen.getAllByRole('link', { name: 'Home' }))
      expect(l).toHaveAttribute('aria-current', 'page');
    for (const l of screen.getAllByRole('link', { name: 'Insights' }))
      expect(l).not.toHaveAttribute('aria-current');
  });

  it('keeps Home lit on /today/<date> (date view is Home, spec R1)', () => {
    pathname.mockReturnValue('/today/2026-10-03');
    render(<NavShell><main>c</main></NavShell>);
    for (const l of screen.getAllByRole('link', { name: 'Home' }))
      expect(l).toHaveAttribute('aria-current', 'page');
  });

  it('lights Habits on /habits', () => {
    pathname.mockReturnValue('/habits');
    render(<NavShell><main>c</main></NavShell>);
    for (const l of screen.getAllByRole('link', { name: 'Habits' }))
      expect(l).toHaveAttribute('aria-current', 'page');
  });

  it('lights no tab on /add-habit', () => {
    pathname.mockReturnValue('/add-habit');
    render(<NavShell><main>c</main></NavShell>);
    expect(screen.queryAllByRole('link', { name: /home|habits|calendar|insights|settings/i })
      .filter((l) => l.getAttribute('aria-current') === 'page')).toHaveLength(0);
  });

  it('shows the FAB on Home, date views, and Habits only', () => {
    for (const p of ['/home', '/today/2026-10-03', '/habits']) {
      pathname.mockReturnValue(p);
      const { unmount } = render(<NavShell><main>c</main></NavShell>);
      expect(fab()).not.toBeNull();
      unmount();
    }
    for (const p of ['/calendar', '/insights', '/settings', '/add-habit']) {
      pathname.mockReturnValue(p);
      const { unmount } = render(<NavShell><main>c</main></NavShell>);
      expect(fab()).toBeNull();
      unmount();
    }
  });

  it('reserves bottom room for the FAB (spec V6: never covers the last row)', () => {
    pathname.mockReturnValue('/home');
    const a = render(<NavShell><main>c</main></NavShell>);
    expect(a.container.querySelector('main')!.parentElement!.className).toContain('pb-40');
    a.unmount();
    pathname.mockReturnValue('/calendar');
    const b = render(<NavShell><main>c</main></NavShell>);
    expect(b.container.querySelector('main')!.parentElement!.className).toContain('pb-24');
  });

  // ——— slice D pins, carried forward (labels updated to Home) ———
  it('mounts the background scene exactly once behind the content (slice D R3)', () => {
    const { container } = render(<NavShell><main>content</main></NavShell>);
    expect(container.querySelectorAll('.bg-scene')).toHaveLength(1);
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('renders its children', () => {
    render(<NavShell><main>content</main></NavShell>);
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('keeps the glass-nav surface on both nav variants and never paints an opaque canvas (slice D R5)', () => {
    const { container } = render(<NavShell><main>c</main></NavShell>);
    const navs = container.querySelectorAll('nav[aria-label="Primary"]');
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      expect(nav.className).toContain('glass-nav');
      expect(nav.className).not.toContain('bg-[var(--color-bg)]');
    }
    expect(navs[0].className).toContain('border-r');            // tablet rail / desktop sidebar
  });
  it('renders the phone bar as a floating pill with an outline and a hard shadow (UI refresh)', () => {
    const { container } = render(<NavShell><main>c</main></NavShell>);
    const pill = container.querySelectorAll('nav[aria-label="Primary"]')[1];
    for (const cls of ['fixed', 'inset-x-3', 'rounded-full', 'border-2', 'md:hidden', 'shadow-[0_4px_0_var(--color-shadow-ink)]']) {
      expect(pill.className).toContain(cls);
    }
    expect(pill.className).not.toContain('border-t');
    expect(pill.className).toContain('env(safe-area-inset-bottom)');
  });
  it('gives every phone tab a 48px target and keeps the label (accessible names unchanged)', () => {
    const { container } = render(<NavShell><main>c</main></NavShell>);
    const pill = container.querySelectorAll('nav[aria-label="Primary"]')[1];
    const links = pill.querySelectorAll('a');
    expect(links).toHaveLength(5);
    for (const link of links) {
      expect(link.className).toContain('min-h-12');
      expect(link.textContent?.trim().length).toBeGreaterThan(0);
    }
  });
  it('lights the active tab with the accent fill and on-accent label, everyone else subtle (contrast)', () => {
    render(<NavShell><main>c</main></NavShell>);
    const home = screen.getAllByRole('link', { name: 'Home' });   // [0] sidebar, [1] phone pill
    for (const link of home) {
      expect(link.className).toContain('bg-[var(--color-accent)]');
      expect(link.className).toContain('text-[var(--color-on-accent)]');
    }
    const insights = screen.getAllByRole('link', { name: 'Insights' })[1];
    expect(insights.className).toContain('text-[var(--color-subtle)]');
    expect(insights.className).not.toContain('bg-[var(--color-accent)]');
  });
  it('styles the Add habit control and the FAB as outlined buttons with a hard shadow', () => {
    render(<NavShell><main>c</main></NavShell>);
    expect(screen.getByRole('link', { name: 'Add habit' }).className).toContain('btn-primary');
    const fabEl = fab()!;
    expect(fabEl.className).toContain('border-2');
    expect(fabEl.className).toContain('shadow-[0_4px_0_var(--color-shadow-ink)]');
  });
  it('announces when the browser is offline (offline foundation)', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    try {
      render(<NavShell><main>c</main></NavShell>);
      expect(screen.getByText(/you're offline/i)).toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    }
  });
  it('asks the browser to keep the stored data (best effort)', async () => {
    const persist = vi.fn(async () => true);
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist, persisted: async () => false } });
    try {
      render(<NavShell><main>c</main></NavShell>);
      await waitFor(() => expect(persist).toHaveBeenCalled());
    } finally {
      Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined });
    }
  });
});
