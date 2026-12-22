# -*- coding: utf-8 -*-
"""生成 iOS WebClip 桌面图标（256×256 PNG）。

与安卓保持一致：取安卓工程 mipmap-xxxhdpi/ic_launcher.png（揽胜运动S 徽标），
补成不透明黑底（避免 iOS 圆角裁切出现白边），缩放到 256×256。
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'andiro', 'apkbuild-landroversport',
                   'res', 'mipmap-xxxhdpi', 'ic_launcher.png')
OUT = os.path.join(HERE, 'icon-256.png')


def build(size=256):
    im = Image.open(SRC).convert('RGBA')
    bg = Image.new('RGBA', im.size, (0, 0, 0, 255))
    bg.paste(im, mask=im.split()[-1])
    im = bg.convert('RGB').resize((size, size), Image.LANCZOS)
    im.save(OUT, 'PNG', optimize=True)
    print('icon:', OUT, os.path.getsize(OUT), 'bytes', im.size)


if __name__ == '__main__':
    build()
