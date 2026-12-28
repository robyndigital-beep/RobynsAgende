from PIL import Image, ImageDraw
import sys
n=1024; im=Image.new('RGBA',(n,n)); d=ImageDraw.Draw(im)
d.rounded_rectangle((150,90,874,934),70,fill='#5a2230')
d.rounded_rectangle((250,90,874,934),70,fill='#fbfaf8'); d.rectangle((250,90,330,934),fill='#fbfaf8')
for i,y in enumerate((310,510,710)):
    d.rounded_rectangle((350,y-45,440,y+45),10,outline='#5a2230',width=16)
    d.rectangle((490,y-8,780,y+8),fill='#5a2230')
d.line((368,308,392,334,456,250),fill='#5a2230',width=24)
im.save('build/icon.png'); im.save('build/icon.ico',sizes=[(s,s) for s in (16,32,48,64,128,256)]); im.save('build/icon.icns')
im.resize((64,64),Image.LANCZOS).save('src/tray.png')
