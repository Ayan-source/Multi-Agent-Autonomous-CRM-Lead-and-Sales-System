import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

// Server rendering checks actual React screens without API calls or browser effects.
globalThis.window = { matchMedia: () => ({ matches: false }) };
globalThis.localStorage = { getItem: () => null };
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { ThemeProvider } = await vite.ssrLoadModule('/src/Theme.tsx');
  const { AuthProvider } = await vite.ssrLoadModule('/src/Auth.tsx');
  const screens = [['Landing','Landing'],['Auth','Login'],['Auth','Register'],['Dashboard','Dashboard'],['Crm','Leads'],['Crm','NewLead'],['Crm','BusinessProfiles'],['Crm','NewProfile'],['Companies','SavedCompanies'],['Reviews','Reviews'],['ReplyReviews','ReplyReviews'],['Knowledge','Knowledge'],['Workflows','Workflows']];
  for (const mode of ['light','dark']) for (const [file, name] of screens) {
    globalThis.localStorage.getItem = () => mode;
    const module = await vite.ssrLoadModule(`/src/${file}.tsx`);
    const html = renderToStaticMarkup(h(MemoryRouter, {}, h(ThemeProvider, {}, h(AuthProvider, {}, h(module[name])))));
    assert.ok(html.includes('<main'), `${name}: missing main landmark`);
    assert.ok(html.includes('aria-label="Appearance"'), `${name}: missing theme controls`);
    assert.ok(html.includes(`aria-pressed="true">${mode === 'light' ? 'Light' : 'Dark'}`), `${name}: saved appearance was not restored`);
    assert.ok(!html.includes('undefined'), `${name}: undefined content`);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, `${name}: expected one primary heading`);
    if (name === 'Login' || name === 'Register') {
      assert.ok(html.includes('type="password"'));
      assert.ok(html.includes('<form'));
    }
  }
  const cssFiles = readdirSync(new URL('./dist/assets/', import.meta.url)).filter(file => file.endsWith('.css'));
  const css = cssFiles.map(file => readFileSync(new URL(`./dist/assets/${file}`, import.meta.url),'utf8')).join('\n');
  for (const marker of ['--sg-bg','--sg-brand','.bg-brand','.text-on-brand','prefers-reduced-motion','/fonts/onest-400.woff2']) assert.ok(css.includes(marker), `Missing compiled style: ${marker}`);
  for (const weight of [400,500]) assert.ok(readFileSync(new URL(`./dist/fonts/onest-${weight}.woff2`,import.meta.url)).length > 10000);
  console.log(JSON.stringify({ screens: screens.length, themes: 2, screenRenders: screens.length * 2, rendering: 'passed', compiledStyles: 'passed', applicationRequests: 0, browserReview: 'pending' }));
} finally { await vite.close(); }
