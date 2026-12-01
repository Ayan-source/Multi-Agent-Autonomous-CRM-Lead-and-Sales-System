const fs = require('node:fs');
const path = require('node:path');
const replacements = {
  'bg-[#f5f8f3]':'bg-paper','border-stone-100':'border-line','border-teal-900':'border-brand','border-teal-800':'border-brand',
  'text-amber-900':'text-warning','bg-amber-50':'bg-warning-soft','border-amber-200':'border-warning',
  'bg-[#f5f5f1]':'bg-paper','bg-[#fffefa]':'bg-canvas','text-[#172c2a]':'text-ink','border-[#dce2da]':'border-line',
  'text-[#126d63]':'text-brand','bg-[#126d63]':'bg-brand','text-[#697a70]':'text-muted',
  'bg-white':'bg-canvas','bg-stone-50':'bg-paper','bg-stone-100':'bg-paper',
  'border-stone-200':'border-line','border-stone-300':'border-line',
  'text-stone-500':'text-muted','text-stone-600':'text-muted','text-stone-700':'text-ink','text-stone-800':'text-ink',
  'text-teal-700':'text-brand','text-teal-800':'text-brand','text-teal-900':'text-brand',
  'bg-teal-50':'bg-tint','bg-teal-100':'bg-tint','bg-teal-700':'bg-brand','bg-teal-800':'bg-brand','bg-teal-900':'bg-brand',
  'border-teal-100':'border-line','border-teal-200':'border-line','border-teal-700':'border-brand',
  'outline-teal-700':'outline-brand','text-red-700':'text-danger','text-red-800':'text-danger','text-red-900':'text-danger','bg-red-50':'bg-danger-soft','border-red-200':'border-danger',
  'text-green-800':'text-success','bg-green-50':'bg-success-soft',
  'font-semibold':'font-medium',
};
function walk(dir) {
  for(const file of fs.readdirSync(dir,{withFileTypes:true})) {
    const target = path.join(dir,file.name);
    if(file.isDirectory()) {walk(target);continue;}
    if(!file.name.endsWith('.tsx'))continue;
    let text = fs.readFileSync(target,'utf8');
    for(const [from,to] of Object.entries(replacements))text = text.replaceAll(from,to);
    // Buttons with a brand background use a theme-aware foreground.
    text = text.replace(/className="([^"]*)"/g,(match,classes)=>`className="${classes.includes('bg-brand')?classes.replaceAll('text-white','text-on-brand'):classes}"`);
    if(file.name==='Auth.tsx') {
      text = text.replaceAll('<main className="grid min-h-screen place-items-center bg-paper p-6 text-ink">','<AuthShell>').replaceAll('  </main>;','  </AuthShell>;');
      text = text.replaceAll('return <Navigate to="/" replace />','return <Navigate to="/dashboard" replace />').replace('await refresh(); navigate("/",','await refresh(); navigate("/dashboard",');
    }
    fs.writeFileSync(target,text,'utf8');
  }
}
walk(path.join(__dirname,'src'));
