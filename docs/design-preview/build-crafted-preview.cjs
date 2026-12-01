const fs = require('node:fs');
const path = require('node:path');
const local = file => path.join(__dirname, file);
let html = fs.readFileSync(local('salesgenie-studio-preview.html'), 'utf8');
html = html.replaceAll('salesgenie-studio-preview', 'salesgenie-crafted-preview');
html = html.replace('  function content(s,design) {', fs.readFileSync(local('crafted-direction.js'), 'utf8') + '\n  function content(s,design) {');
html = html.replace("s.screen==='welcome')return studioWelcome();", "s.screen==='welcome')return craftedWelcome();");
html = html.replace("app.querySelector('.sg-main').innerHTML=content(s,design);", "app.querySelector('.sg-main').innerHTML=content(s,design);\n    craftedMotion(app);");
let fonts = '';
for (const weight of [400,500]) {
  const bytes = fs.readFileSync(path.join(__dirname,'../../frontend/node_modules/@fontsource/onest/files',`onest-latin-${weight}-normal.woff2`));
  fonts += `@font-face{font-family:'Onest Preview';font-weight:${weight};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${bytes.toString('base64')}) format('woff2')}\n`;
}
html = html.replace('</style>', fonts + fs.readFileSync(local('crafted-direction.css'),'utf8')+'\n</style>');
fs.writeFileSync(local('salesgenie-crafted-preview.html'),html,'utf8');
console.log(JSON.stringify({file:'salesgenie-crafted-preview.html',bytes:Buffer.byteLength(html),screens:21,embeddedFonts:[400,500]}));
