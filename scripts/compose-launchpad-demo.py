from PIL import Image,ImageDraw,ImageFont,ImageChops
from pathlib import Path
p=Path('launchpad-capture')
im=Image.open(p/'map-overview.png').convert('RGB')
detail=Image.open(p/'map-detail.png').convert('RGB')
bg=im.getpixel((0,0))
def content_crop(im):
    diff=ImageChops.difference(im,Image.new('RGB',im.size,im.getpixel((0,0)))).convert('L').point(lambda v:255 if v>14 else 0)
    box=diff.getbbox()
    return im.crop(box) if box else im
def fit(im,w,h):
    im=im.copy();im.thumbnail((w,h),Image.Resampling.LANCZOS)
    return im
# Keep original screenshot pixels and actual renderer colors.
banner=Image.new('RGB',(1920,1080),bg)
d=ImageDraw.Draw(banner)
fonts=Path('/usr/share/fonts/truetype/dejavu')
f=lambda name,size:ImageFont.truetype(str(fonts/name),size)
d.rectangle((88,70,152,78),fill='#8C1420')
d.text((84,102),'Campus Map Builder',font=f('DejaVuSans-Bold.ttf',78),fill='#25272A')
d.text((88,202),'Create, export, and integrate interactive campus maps.',font=f('DejaVuSans.ttf',33),fill='#5C6066')
hero=content_crop(im)
factor=min(1740/hero.width,780/hero.height)
hero=hero.resize((round(hero.width*factor),round(hero.height*factor)),Image.Resampling.LANCZOS)
banner.paste(hero,((1920-hero.width)//2,270+(770-hero.height)//2))
banner.save(p/'banner-1920x1080.png')
# Square crop from genuine floor-highlight screenshot; preserve aspect ratio.
crop=content_crop(detail)
canvas=Image.new('RGB',(512,512),detail.getpixel((0,0)))
factor=min(480/crop.width,480/crop.height)
crop=crop.resize((round(crop.width*factor),round(crop.height*factor)),Image.Resampling.LANCZOS)
canvas.paste(crop,((512-crop.width)//2,(512-crop.height)//2))
canvas.save(p/'icon-512.png')
