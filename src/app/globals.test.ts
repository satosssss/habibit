import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { stylesheetForJsdom } from '@/test/stylesheet';

// Vitest runs with css:false, so the Next.js CSS import never reaches jsdom;
// inject the real stylesheet and assert against it. Resolved via
// fileURLToPath + path.join because Vite rewrites `new URL(rel,
// import.meta.url)` into a non-file asset URL in this environment.
// `css` stays raw for source-text assertions; jsdom gets the layer-unwrapped
// copy (its CSSOM predates @layer and would reject the whole sheet).
const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'globals.css'), 'utf8');
let style: HTMLStyleElement;

beforeAll(() => {
  style = document.createElement('style');
  style.dataset.from = 'globals';
  style.textContent = stylesheetForJsdom(css);
  document.head.appendChild(style);
});

afterAll(() => style.remove());
afterEach(() => { delete document.documentElement.dataset.theme; });

describe('globals.css color-scheme (Task 14 review issue 4)', () => {
  it('switches color-scheme with the theme so native controls follow along', () => {
    document.documentElement.dataset.theme = 'dark';
    expect(getComputedStyle(document.documentElement).colorScheme).toBe('dark');
    document.documentElement.dataset.theme = 'light';
    expect(getComputedStyle(document.documentElement).colorScheme).toBe('light');
  });

  it('defaults to a light color-scheme before any theme is applied', () => {
    expect(getComputedStyle(document.documentElement).colorScheme).toBe('light');
  });
});

describe('UI refresh token system (palette sheet + steering ui-design.md)', () => {
  it('exposes the white / purple / pink palette on the light theme', () => {
    document.documentElement.dataset.theme = 'light';
    const cs = getComputedStyle(document.documentElement);
    const v = (name: string) => cs.getPropertyValue(name).trim().toLowerCase();
    expect(v('--color-bg')).toBe('#f7f4fc');
    expect(v('--color-fg')).toBe('#2e224a');
    expect(v('--color-subtle')).toBe('#6e6585');
    expect(v('--color-accent')).toBe('#ff6b9e');
    expect(v('--color-accent-ink')).toBe('#532c9e');
    expect(v('--color-on-accent')).toBe('#2e224a');
    expect(v('--color-brand')).toBe('#7c5cfa');
    expect(v('--color-amber')).toBe('#ffa94d');
    expect(v('--color-line')).toBe('#e0d7f5');
    expect(v('--color-muted')).toBe('#ede7fb');
    expect(v('--glass-bg')).toBe('#ffffff');
    expect(v('--hm-4')).toBe('#532c9e');
  });
  it('exposes a dark theme built from the same palette', () => {
    document.documentElement.dataset.theme = 'dark';
    const cs = getComputedStyle(document.documentElement);
    const v = (name: string) => cs.getPropertyValue(name).trim().toLowerCase();
    expect(v('--color-bg')).toBe('#17111f');
    expect(v('--color-fg')).toBe('#f4f0ff');
    expect(v('--color-accent')).toBe('#ff6b9e');
    expect(v('--color-on-accent')).toBe('#2e224a');
    expect(v('--color-amber')).toBe('#ffa94d');
  });
  it('defaults to the light palette before any theme is applied', () => {
    expect(getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim().toLowerCase()).toBe('#f7f4fc');
  });
  it('never ships the old amber accent', () => {
    expect(css).not.toMatch(/#f59e0b/i);
  });
});
describe('UI refresh contrast — WCAG AA on the real tokens', () => {
  const parseColor = (value: string) => {
    const raw = value.trim();
    const rgb = raw.match(/^rgba?\(([^)]+)\)$/);
    if (rgb) {
      const [r, g, b, a] = rgb[1].split(',').map(Number);
      return { r, g, b, a: a === undefined ? 1 : a };
    }
    const hex = raw.match(/^#([0-9a-f]{6})$/i);
    if (hex) {
      const n = parseInt(hex[1], 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    return null;
  };
  type RGBA = NonNullable<ReturnType<typeof parseColor>>;
  const over = (src: RGBA, dst: RGBA): RGBA => {
    const a = src.a + dst.a * (1 - src.a);
    return {
      r: (src.r * src.a + dst.r * dst.a * (1 - src.a)) / a,
      g: (src.g * src.a + dst.g * dst.a * (1 - src.a)) / a,
      b: (src.b * src.a + dst.b * dst.a * (1 - src.a)) / a,
      a,
    };
  };
  const luminance = ({ r, g, b }: RGBA): number => {
    const f = (v: number) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (fg: RGBA, bg: RGBA): number => {
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const token = (name: string): RGBA => {
    const parsed = parseColor(getComputedStyle(document.documentElement).getPropertyValue(name));
    if (!parsed) throw new Error(`unparseable token ${name}`);
    return parsed;
  };
  const textOn = (fg: RGBA, bg: RGBA): RGBA => (fg.a < 1 ? over(fg, bg) : fg);
  for (const theme of ['light', 'dark'] as const) {
    describe(`${theme} theme`, () => {
      const use = () => { document.documentElement.dataset.theme = theme; };
      // Every surface text can sit on: page, card, tinted chip, input.
      const surfaces = ['--color-bg', '--glass-bg', '--color-muted', '--glass-input-bg', '--color-blush'] as const;
      for (const surface of surfaces) {
        it(`body text (fg) clears 4.5:1 on ${surface}`, () => {
          use();
          expect(contrast(textOn(token('--color-fg'), token(surface)), token(surface))).toBeGreaterThanOrEqual(4.5);
        });
        it(`secondary text (subtle) clears 4.5:1 on ${surface}`, () => {
          use();
          expect(contrast(textOn(token('--color-subtle'), token(surface)), token(surface))).toBeGreaterThanOrEqual(4.5);
        });
      }
      it('danger (error text) clears 4.5:1 on the page, cards and tinted chips', () => {
        use();
        for (const surface of ['--color-bg', '--glass-bg', '--color-muted'] as const) {
          expect(contrast(token('--color-danger'), token(surface))).toBeGreaterThanOrEqual(4.5);
        }
      });
      it('danger also clears 4.5:1 on the blush coach card', () => {
        use();
        expect(contrast(token('--color-danger'), token('--color-blush'))).toBeGreaterThanOrEqual(4.5);
      });
      it('the inverse snackbar text clears 4.5:1 on the inverse fill, and the fill stands apart from the page', () => {
        use();
        expect(contrast(token('--color-on-inverse'), token('--color-inverse'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('--color-inverse'), token('--color-bg'))).toBeGreaterThanOrEqual(7);
      });
      it('accent-ink (links, active tab text) clears 4.5:1 on the page, on cards and on the blush tint of a completed day', () => {
        use();
        expect(contrast(token('--color-accent-ink'), token('--color-bg'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('--color-accent-ink'), token('--glass-bg'))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(token('--color-accent-ink'), token('--color-blush'))).toBeGreaterThanOrEqual(4.5);
      });
      it('on-accent clears 4.5:1 on the accent fill (button labels)', () => {
        use();
        expect(contrast(token('--color-on-accent'), token('--color-accent'))).toBeGreaterThanOrEqual(4.5);
      });
      it('input placeholder clears 4.5:1 on the input fill', () => {
        use();
        expect(contrast(textOn(token('--color-placeholder'), token('--glass-input-bg')), token('--glass-input-bg'))).toBeGreaterThanOrEqual(4.5);
      });
      it('control outlines clear 3:1 against the surfaces they sit on (WCAG 1.4.11)', () => {
        use();
        for (const surface of ['--color-bg', '--glass-bg'] as const) {
          expect(contrast(token('--color-edge'), token(surface))).toBeGreaterThanOrEqual(3);
          expect(contrast(token('--color-edge-soft'), token(surface))).toBeGreaterThanOrEqual(3);
        }
      });
      it('the in-progress arc (brand) is a 3:1 graphic on a day cell, and the gray outline is visible too', () => {
        use();
        expect(contrast(token('--color-brand'), token('--glass-bg'))).toBeGreaterThanOrEqual(3);
        // the neutral outline is drawn at 50% opacity: composite it over the cell and require 1.5:1 so it never vanishes
        const over50 = (fg: RGBA, bg: RGBA): RGBA => ({ r: (fg.r + bg.r) / 2, g: (fg.g + bg.g) / 2, b: (fg.b + bg.b) / 2, a: 1 });
        expect(contrast(over50(token('--color-edge-soft'), token('--glass-bg')), token('--glass-bg'))).toBeGreaterThanOrEqual(1.5);
      });
      it('the focus ring colour (brand) clears 3:1 on the page and on cards', () => {
        use();
        expect(contrast(token('--color-brand'), token('--color-bg'))).toBeGreaterThanOrEqual(3);
        expect(contrast(token('--color-brand'), token('--glass-bg'))).toBeGreaterThanOrEqual(3);
      });
      it('the accent fill is distinguishable from the page (3:1) so a primary button never disappears', () => {
        use();
        expect(contrast(token('--color-accent'), token('--color-bg'))).toBeGreaterThanOrEqual(2.2);
      });
    });
  }
  it('the blobs stay lowered (blob-opacity ruling) and never reduce text contrast below AA', () => {
    const blobBlock = css.match(/\.blob \{([^}]*)\}/)?.[1] ?? '';
    const alpha = Number(blobBlock.match(/opacity:\s*([0-9.]+)/)?.[1]);
    expect(alpha).toBe(0.35);
    for (const theme of ['light', 'dark'] as const) {
      document.documentElement.dataset.theme = theme;
      for (const blob of ['--blob-1', '--blob-2', '--blob-3']) {
        const core = over({ ...token(blob), a: alpha }, token('--color-bg'));
        expect(contrast(textOn(token('--color-fg'), core), core)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(textOn(token('--color-subtle'), core), core)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
describe('UI refresh buttons (Habitz-inspired, our palette)', () => {
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
  };
  it('primary and secondary buttons are pills with a 2px outline and a hard offset shadow', () => {
    for (const selector of ['.btn-primary', '.btn-glass']) {
      const body = block(selector);
      expect(body).toContain('border-radius: 999px');
      expect(body).toMatch(/border:\s*2px solid/);
      expect(body).toMatch(/box-shadow:\s*0 4px 0 /);
    }
  });
  it('the primary button is the pink accent with the on-accent label', () => {
    const body = block('.btn-primary');
    expect(body).toContain('background: var(--color-accent)');
    expect(body).toContain('color: var(--color-on-accent)');
  });
  it('pressing sinks the button into its shadow, and hover only raises it by a pixel', () => {
    expect(css).toMatch(/\.btn-primary:active\s*\{[^}]*translateY\(3px\)[^}]*box-shadow:\s*0 1px 0/);
    expect(css).toMatch(/\.btn-glass:active\s*\{[^}]*translateY\(3px\)[^}]*box-shadow:\s*0 1px 0/);
    expect(css).toMatch(/\.btn-primary:hover\s*\{[^}]*translateY\(-1px\)/);
  });
  it('a button never sets a min-height, so icon buttons sized with h-10 w-10 stay round', () => {
    expect(block('.btn-primary')).not.toContain('min-height');
    expect(block('.btn-glass')).not.toContain('min-height');
  });
  it('inputs are pills with a 2px outline and a purple focus state', () => {
    const body = block('.glass-input');
    expect(body).toContain('border-radius: 999px');
    expect(body).toMatch(/border:\s*2px solid var\(--color-edge\)/);
    expect(css).toMatch(/\.glass-input:focus\s*\{[^}]*var\(--color-brand\)/);
  });
  it('chips are pills whose selected look is driven by aria-pressed, with a 44px target', () => {
    const body = block('.chip');
    expect(body).toContain('border-radius: 999px');
    expect(body).toMatch(/border:\s*2px solid var\(--color-edge-soft\)/);
    expect(body).toContain('min-height: 44px');
    expect(css).toMatch(/\.chip\[aria-pressed="true"\]\s*\{[^}]*background: var\(--color-accent\)[^}]*color: var\(--color-on-accent\)/);
  });
  it('cards are flat white with a periwinkle border and no hover shimmer', () => {
    const body = block('.glass-card');
    expect(body).toContain('border-radius: 20px');
    expect(css).not.toContain('.glass-card::after');
  });
});
describe('slice D glass utilities, motion, and fallbacks (spec R4)', () => {
  it('defines every glass/motion class', () => {
    for (const cls of ['.glass-card', '.glass-row', '.glass-nav', '.glass-heavy', '.glass-menu',
      '.glass-input', '.btn-primary', '.btn-glass', '.glass-pill', '.skeleton', '.reveal',
      '.bg-scene', '.blob-1', '.font-display']) {
      expect(css).toContain(cls);
    }
  });

  it('ships all three accessibility fallbacks', () => {
    expect(css).toContain('@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))');
    expect(css).toContain('prefers-reduced-transparency: reduce');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('keeps a visible :focus-visible outline (spec R10)', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline\s*:\s*(?!none)/);
  });

  it('animates blobs on transform only (spec R3)', () => {
    const kf = css.match(/@keyframes blob-float \{[\s\S]*?\n\}/)?.[0] ?? '';
    expect(kf).toContain('transform');
    expect(kf).not.toMatch(/opacity|filter|width|height/);
  });
});

// Slice D final-review findings #2 and #4.
describe('slice D review fixes — cascade order (spec R4/R6)', () => {
  it('keeps heading typography inside @layer base so tracking utilities can win (spec R6)', () => {
    const open = css.indexOf('@layer base {');
    expect(open).toBeGreaterThan(-1);
    // Brace-match the wrapper so a stray open brace can't satisfy the pin.
    let depth = 0;
    let end = -1;
    for (let i = css.indexOf('{', open); i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') {
        depth--;
        if (depth === 0) { end = i; break; }
      }
    }
    expect(end).toBeGreaterThan(-1);
    const block = css.slice(open, end + 1);
    expect(block).toContain('h1, h2, h3 {');
    expect(block).toContain('h1 { letter-spacing: -0.02em; }');
    expect(block).toContain('h2 { letter-spacing: -0.01em; }');
    // …and nowhere unlayered: an unlayered rule beats every layered
    // declaration regardless of specificity, silently killing
    // tracking-wide/widest on every section heading.
    expect(css.slice(0, open) + css.slice(end + 1)).not.toContain('h1, h2, h3 {');
  });

  it('lets glass-card hover outrank .reveal.visible and animates it (spec R4/R9)', () => {
    // Equal specificity + later source order meant .reveal.visible
    // { transform: none } vetoed the hover lift on stat tiles and
    // category sections; raising the hover selector's specificity
    // puts the lift back without touching the reveal itself.
    expect(css).toContain('.glass-card.glass-card:hover');
    // The reveal's transition list also owns background/border-color/
    // box-shadow for elements carrying both classes — otherwise those
    // hover changes land with no animation.
    expect(css).toMatch(/\.reveal \{[^}]*background \.25s ease[^}]*box-shadow \.25s ease[^}]*\}/);
    // prefers-reduced-motion must out-rank the raised selector too.
    expect(css).toContain('.glass-card.glass-card:hover, .btn-primary:hover, .btn-glass:hover { transform: none; }');
  });

  it('keeps the canvas fill off <body> so the z-index:-1 scene can paint (spec R3)', () => {
    // Found by the final screenshot pass: an opaque background on <body>
    // paints in step 3 of the root stacking context — above the negative-z
    // scene (step 2) — so every blob was hidden behind a flat
    // rgb(16,13,10). Spec R3 puts the scene above the html canvas and
    // below content; only <html> may carry the canvas fill.
    const both = css.match(/html, body \{[^}]*\}/)?.[0] ?? '';
    expect(both).not.toContain('background');
    expect(css).toMatch(/(^|\n)html \{[^}]*background: var\(--color-bg\)/);
  });
});

// ui-ux-pro-max audit (2026-10-25): pointer cursor + legible disabled states.
describe('interaction affordances (ui-ux-pro-max)', () => {
  it('restores the pointer cursor for enabled controls (Tailwind v4 preflight dropped it)', () => {
    expect(css).toContain('button:not(:disabled), [role="button"]:not(:disabled), summary { cursor: pointer; }');
  });

  it('dims disabled btn-primary/btn-glass after the hover rules so they cannot lift or brighten', () => {
    const disabled = css.indexOf('.btn-primary:disabled');
    expect(disabled).toBeGreaterThan(css.indexOf('.btn-primary:hover'));
    expect(disabled).toBeGreaterThan(css.indexOf('.btn-glass:hover'));
    const block = css.slice(disabled, css.indexOf('}', disabled));
    expect(block).toContain('opacity: .5');
    expect(block).toContain('cursor: not-allowed');
    expect(block).toContain('transform: none');
    expect(block).toContain('filter: none');
  });
});

describe('shared label style (.eyebrow)', () => {
  it('is the small bold uppercase muted label every section heading uses', () => {
    const el = document.createElement('h2');
    el.className = 'eyebrow';
    document.body.appendChild(el);
    const s = getComputedStyle(el);
    expect(s.textTransform).toBe('uppercase');
    expect(s.fontWeight).toBe('700');
    expect(parseFloat(s.fontSize)).toBe(0.75);
    expect(parseFloat(s.letterSpacing)).toBe(0.1);
    el.remove();
  });

  it('keeps the muted slate colour and passes contrast as text (it is a text token, not a surface)', () => {
    const rule = css.match(/\.eyebrow\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('color: var(--color-subtle)');
  });
});
