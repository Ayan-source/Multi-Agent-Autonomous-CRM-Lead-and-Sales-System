"""Create review sheets from the actual Windows PDF page renders."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/deliverables'
font=ImageFont.truetype('C:/Windows/Fonts/calibri.ttf',16)
result={}
for folder,name,width in [('report-pages','report-overview.png',300),('presentation-pages','presentation-overview.png',440)]:
    paths=sorted((OUT/folder).glob('page-*.png'))
    assert paths,folder
    thumbnails=[]
    for path in paths:
        image=Image.open(path).convert('RGB');image.thumbnail((width,round(width*1.415) if folder=='report-pages' else round(width*9/16)));thumbnails.append(image)
    cell_h=max(image.height for image in thumbnails)+35
    sheet=Image.new('RGB',(3*(width+20)+20,((len(paths)+2)//3)*cell_h+20),'#E6EBF2');pen=ImageDraw.Draw(sheet)
    for index,image in enumerate(thumbnails):
        x=20+index%3*(width+20);y=20+index//3*cell_h
        sheet.paste(image,(x,y));pen.text((x,y+image.height+5),f'{index+1:02d}',fill='#142D4E',font=font)
    sheet.save(OUT/name);result[folder]={'pages':len(paths),'source':'Actual Windows.Data.Pdf rasterization','overview':name}
(OUT/'render-validation.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps(result))
