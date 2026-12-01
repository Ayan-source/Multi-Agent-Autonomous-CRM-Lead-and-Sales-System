export function classificationMetrics(rows: ReadonlyArray<{ actual: boolean; predicted: boolean }>) {
  let tp=0, tn=0, fp=0, fn=0;
  for (const row of rows) {
    if (typeof row.actual !== "boolean" || typeof row.predicted !== "boolean") throw new Error("Labels and predictions must be boolean.");
    if (row.actual && row.predicted) tp++;
    else if (row.actual) fn++;
    else if (row.predicted) fp++;
    else tn++;
  }
  return { samples: rows.length, truePositive: tp, trueNegative: tn, falsePositive: fp, falseNegative: fn,
    precision: tp+fp ? tp/(tp+fp) : null, recall: tp+fn ? tp/(tp+fn) : null,
    f1: 2*tp+fp+fn ? 2*tp/(2*tp+fp+fn) : null, accuracy: rows.length ? (tp+tn)/rows.length : null };
}

/** Strict bounded RFC-style CSV parser, including escaped quotes and multiline fields. */
export function parseCsv(text: string) {
  if (Buffer.byteLength(text)>10_000_000) throw new Error("CSV exceeds the 10 MB evaluation limit.");
  const rows: string[][]=[]; let row: string[]=[]; let field=""; let quoted=false; let closed=false;
  function cell() { row.push(field);field="";closed=false; }
  function line() { cell();if(row.some(value=>value!=="")) rows.push(row);row=[];if(rows.length>10001)throw new Error("CSV exceeds 10,000 records."); }
  text=text.replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++) {
    const char=text[i];
    if(quoted) { if(char==='"') { if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;} }else field+=char;continue; }
    if(char===','){cell();continue;}
    if(char==='\n'||char==='\r'){if(char==='\r'&&text[i+1]==='\n')i++;line();continue;}
    if(closed)throw new Error("Unexpected text after a quoted CSV value.");
    if(char==='"'){if(field)throw new Error("Unexpected CSV quote.");quoted=true;}else field+=char;
  }
  if(quoted)throw new Error("Unclosed CSV quote.");
  if(field||row.length||closed)line();
  const headers=rows.shift();
  if(!headers?.length || new Set(headers).size!==headers.length || headers.some(value=>!value.trim()||["__proto__","constructor","prototype"].includes(value))) throw new Error("CSV headers must be present and unique.");
  return rows.map(values=>{if(values.length!==headers.length)throw new Error("CSV column count mismatch.");return Object.fromEntries(headers.map((key,i)=>[key,values[i]]));});
}
