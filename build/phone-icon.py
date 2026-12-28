# The phone icon: a leather cover, a page, and the planner's tabs.
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
N = 1024; img = Image.new('RGB', (N, N), '#4a1624')
g = Image.open('src/leather.png').convert('L').resize((512, 512)); t = Image.new('L', (N, N))
for x in (0, 512):
    for y in (0, 512): t.paste(g, (x, y))
img = Image.blend(img, ImageChops.soft_light(img, Image.merge('RGB', (t,) * 3)), .8)
glow = Image.new('L', (N, N)); ImageDraw.Draw(glow).ellipse((-300, -520, 820, 420), fill=70); img.paste(Image.new('RGB', (N, N), '#a4606f'), mask=glow.filter(ImageFilter.GaussianBlur(170)))
sh = Image.new('L', (N, N)); ImageDraw.Draw(sh).rounded_rectangle((262, 262, 742, 802), 26, fill=150); img.paste(Image.new('RGB', (N, N), '#16060a'), mask=sh.filter(ImageFilter.GaussianBlur(26)))
d = ImageDraw.Draw(img)
for i, c in enumerate(('#23211f', '#2f4a78', '#4f6649')): d.rounded_rectangle((690, 322 + i * 142, 800, 432 + i * 142), 18, fill=c)
d.rounded_rectangle((252, 240, 732, 784), 26, fill='#fcfbf9')
d.rounded_rectangle((316, 330, 392, 406), 12, fill='#7d2a3e'); d.line([(334, 368), (350, 385), (376, 350)], fill='white', width=11, joint='curve')
for y in (478, 626): d.rounded_rectangle((316, y, 392, y + 76), 12, outline='#7d2a3e', width=9)
for y, w in ((368, 666), (516, 620), (664, 648)): d.rounded_rectangle((430, y - 7, w, y + 7), 7, fill='#cfc4bd')
for n in (180, 192, 512): img.resize((n, n), Image.LANCZOS).save(f'{sys.argv[1]}/icon-{n}.png')
