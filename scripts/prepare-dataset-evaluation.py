"""Prepare a private, frozen real-data diagnostic sample; never import contacts into CRM."""
import csv, hashlib, io, json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PRIVATE=ROOT/'backend/evaluation/private'
PUBLIC=ROOT/'docs/evaluation'
INDUSTRIES=['Events Services','Marketing And Advertising','Accounting','Design','Information Technology And Services','Computer Software','Management Consulting','Staffing And Recruiting']
REGIONS=['United Kingdom','United States','Canada']
# Assistant annotations follow the written semantic rubric, before production predictions.
# The selected CSV line numbers are frozen, including difficult title variants and mismatches.
DEVELOPMENT=[5,6,7,8,9,14,20,27,30,33]
HELD_OUT=[4,25,29,37,38,39,41,44,45,46]
POSITIVE={5,14,25,29,39}
def main():
    raw=(ROOT/'globalb2bdataset.csv').read_bytes()
    try:text=raw.decode('utf-8-sig');encoding='utf-8-sig'
    except UnicodeDecodeError:text=raw.decode('cp1252');encoding='windows-1252'
    reader=csv.DictReader(io.StringIO(text));rows=list(reader);fields=reader.fieldnames
    PRIVATE.mkdir(parents=True,exist_ok=True);PUBLIC.mkdir(parents=True,exist_ok=True)
    rubric={'version':'professional-services-v1','business':'PipelineDesk, a fictional source-cited contact qualification and follow-up workspace for professional-service firms.','industries':INDUSTRIES,'regions':REGIONS,'companySize':'1-200','positiveRule':'Known industry and country match the written target, and the title indicates business ownership, executive authority or senior business/marketing management. Semantic title variants count in the reference annotation. Missing company size requires review and does not establish size fit.','negativeRule':'An explicit industry or country mismatch, or an unrelated/non-decision-making role. Unknown facts are not invented.','annotation':'Assistant-authored reference labels; independent human confirmation pending. Not buying-intent labels.','selection':'Purposive 20-record diagnostic selected after a metadata audit; fixed 10/10 split before model predictions. Not a population-representative benchmark.','csvPermission':'Local evaluation explicitly requested by the user. Redistribution licence has not been independently verified; raw contacts remain private.'}
    labels=[];selected=[];review=['# Reference label review (private)','','These are assistant-authored provisional labels, not independently measured human ground truth. Review against rubric.json before claiming human validation.','','| Source line | Split | Role | Industry | Country | Reference fit |','| --- | --- | --- | --- | --- | --- |']
    for line in DEVELOPMENT+HELD_OUT:
        row=rows[line-2];email=row['Email Address'].strip().lower()
        if not email or '@' not in email:raise ValueError('Selected row has no valid identifier')
        label={'id':hashlib.sha256(email.encode()).hexdigest(),'split':'development' if line in DEVELOPMENT else 'held-out','fit':line in POSITIVE}
        labels.append(label);selected.append(row)
        review.append('| '+' | '.join(str(value).replace('|','/') for value in [line,label['split'],row['Decision Maker Title'],row['Industry'] or 'Unknown',row['Country'],'Fit' if label['fit'] else 'Not fit'])+' |')
    source_hash=hashlib.sha256(raw).hexdigest()
    manifest={'source':'User-provided globalb2bdataset.csv; Kaggle leadsblue/b2b-contact-database-sample-dataset','sourceSha256':source_hash,'sourceBytes':len(raw),'decodedAs':encoding,'sourceRows':len(rows),'sampleRows':len(selected),'development':10,'heldOut':10,'referencePositive':len(POSITIVE),'referenceNegative':len(selected)-len(POSITIVE),'missingIndustryRows':sum(not row['Industry'].strip() for row in rows),'companySizeAvailable':False,'annotationStatus':'assistant-authored; human review pending','selection':'purposive diagnostic; not representative','rawContactsPublished':False,'crmImports':0,'providerCalls':0}
    frozen=PRIVATE/'sample-manifest.json'
    if frozen.exists() and json.loads(frozen.read_text())['sourceSha256']!=source_hash:raise ValueError('The frozen source changed; do not overwrite an existing evaluation split')
    for name,value in [('rubric.json',rubric),('labels.json',labels),('sample-manifest.json',manifest)]:
        content=json.dumps(value,indent=2)+'\n';path=PRIVATE/name
        if path.exists() and path.read_text()!=content:raise ValueError(f'Refusing to overwrite frozen {name}')
        path.write_text(content,encoding='utf-8')
    with (PRIVATE/'real-sample.csv').open('w',encoding='utf-8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=fields);writer.writeheader();writer.writerows(selected)
    (PRIVATE/'reference-review.md').write_text('\n'.join(review)+'\n',encoding='utf-8')
    (PUBLIC/'real-data-audit.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(manifest,indent=2))
if __name__=='__main__':main()
