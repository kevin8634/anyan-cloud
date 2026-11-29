import sys, glob, os
from PIL import Image, ImageDraw
d, outp, cols = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 6
fs = sorted(glob.glob(d + '/*.png')); ims = [Image.open(f).convert('RGB') for f in fs]
w, h = ims[0].size; rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (40, 40, 40)); dr = ImageDraw.Draw(S)
for k, (f, im) in enumerate(zip(fs, ims)):
    x, y = (k % cols) * w, (k // cols) * h; S.paste(im, (x, y)); dr.text((x + 6, y + 6), os.path.basename(f)[3:-4], fill=(255, 255, 0))
S.save(outp, quality=85)
