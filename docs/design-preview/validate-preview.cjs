const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, process.argv[2] || 'salesgenie-interface-studies.html'), 'utf8');
const script = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
new vm.Script(script);
const listeners = {};
const announcement = { textContent: '' };
const designs = [...new Set([...source.matchAll(/data-design="([^"]+)"/g)].map(match => match[1]))];
const apps = designs.map(name => {
  const nodes = Object.fromEntries(['.sg-sidebar', '.sg-main', '.sg-topbar', '.sg-foot'].map(key => [key, { innerHTML: '' }]));
  return { dataset: { design: name }, style: {}, nodes, querySelector: key => nodes[key] || null, querySelectorAll: () => [], classList: { contains: () => false, toggle: () => {} } };
});
const root = { querySelectorAll: () => apps, querySelector: () => announcement, contains: () => true, addEventListener: (name, callback) => { listeners[name] = callback; } };
const context = { document: { getElementById: () => root }, window: { addEventListener: () => {} }, console };
vm.runInNewContext(script, context);
function click(app, dataset) { const control = { dataset, closest: () => app }; listeners.click({ target: { closest: () => control } }); }
const screens = ['overview', 'profiles', 'profile', 'icp', 'research', 'company', 'leads', 'lead', 'lead-edit', 'outreach', 'replies', 'workflows', 'workflow', 'workflow-new', 'knowledge', 'source', 'source-edit', 'reviews', 'login', 'register'];
if (source.includes("welcome:'Product homepage'")) screens.unshift('welcome');
for (const app of apps) {
  for (const screen of screens) {
    click(app, { route: screen });
    if (!app.nodes['.sg-main'].innerHTML.includes('<')) throw new Error('Blank screen: ' + screen);
    if (app.nodes['.sg-main'].innerHTML.includes('undefined')) throw new Error('Undefined content: ' + screen);
  }
  click(app, { route: 'outreach' }); click(app, { action: 'approve-draft' });
  if (!app.nodes['.sg-main'].innerHTML.includes('Simulate contact')) throw new Error('Approval interaction failed.');
  click(app, { action: 'simulate' });
  if (!app.nodes['.sg-main'].innerHTML.includes('Simulated contact recorded')) throw new Error('Simulation interaction failed.');
  for (const index of [0, 1, 2]) click(app, { person: String(index) });
  if (app.dataset.design === 'Studio') {
    for (const theme of ['dark', 'light']) {
      click(app, { theme });
      for (const screen of screens) {
        click(app, { route: screen });
        if (app.style.colorScheme !== theme) throw new Error('Theme did not persist during navigation.');
        if (!app.nodes['.sg-topbar'].innerHTML.includes(`data-theme="${theme}" aria-pressed="true"`)) throw new Error('Theme switch does not show its active mode.');
      }
    }
  }
}
if (/(?:fetch\s*\(|XMLHttpRequest|WebSocket)/.test(script)) throw new Error('Preview cannot call application APIs.');
console.log(JSON.stringify({ bytes: Buffer.byteLength(source), variants: designs, screensChecked: apps.length * screens.length, interactions: 'passed', applicationRequests: 'none', fragment: !/<(?:html|head|body)(?:\s|>)/i.test(source) }));
