from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import shutil
root=Path("campus-map-builder/assets")
out=Path("launchpad-output")
out.mkdir(exist_ok=True)
overview=Image.open(root/"bulsu-sarm-overview.webp").convert("RGB")
floor=Image.open(root/"bulsu-sarm-floor.webp").convert("RGB")
assert overview.size==(1360,850) and floor.size==(1360,850)
resample=Image.Resampling.LANCZOS
bg=overview.getpixel((0,0))
banner=Image.new("RGB",(1920,1080),bg)
# The actual map screenshot is unretouched: only crop and rescale.
hero=overview.crop((0,120,1360,740)).resize((1768,806),resample)
banner.paste(hero,(76,250))
d=ImageDraw.Draw(banner)
fonts=Path("/usr/share/fonts/truetype/dejavu")
bold=lambda n: ImageFont.truetype(str(fonts/"DejaVuSans-Bold.ttf"),n)
regular=lambda n: ImageFont.truetype(str(fonts/"DejaVuSans.ttf"),n)
d.rectangle((86,65,149,73),fill="#8C1420")
d.text((82,93),"Campus Map Builder",font=bold(79),fill="#25272A")
d.text((86,191),"Build, export, and integrate interactive campus maps.",font=regular(34),fill="#5C6066")
banner.save(out/"banner-1920x1080.png")
floor.crop((470,140,1150,820)).resize((512,512),resample).save(out/"icon-512.png")
overview.crop((260,125,960,825)).resize((512,512),resample).save(out/"icon-overview-512.png")
shutil.copy2(root/"bulsu-sarm-overview.webp",out/"original-campus-overview.webp")
shutil.copy2(root/"bulsu-sarm-floor.webp",out/"original-floor-highlight.webp")
(out/"README.txt").write_text("Banner and icons are crops/compositions of the existing BulSU Sarm screenshots, with no AI-generated content. Banner: 1920x1080; icons: 512x512. Original screenshots included.\n")
