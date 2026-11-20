"""
生成 og-cover.png（1200x630）——SEO 双域名改造配套（2026-11-20）

背景：index.html 的 og:image / twitter:image 原指向 https://www.fight4beauty.com/og-cover.png，
但该文件不存在（线上返回的是 index.html SPA 回退），分享卡片无图。

设计：复用站内品牌色 #06b6d4（theme-color / primary），深色底 + 青色几何点缀，
标题「攒点工具 | 资源分享社区」+ 副标语，与 index.html 的 title/description 一致。

用法：python .temp/seo-audit/gen-og-cover.py
产物：frontApps/apps/admin/public/og-cover.png
"""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630

BG_TOP = (6, 14, 22)       # 深蓝黑（近 #060e16）
BG_BOT = (10, 26, 38)      # 稍亮
ACCENT = (6, 182, 212)     # #06b6d4 品牌青
ACCENT_DIM = (6, 182, 212, 40)
TEXT_MAIN = (240, 248, 255)
TEXT_SUB = (150, 175, 195)

FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FONT_REG = "C:/Windows/Fonts/msyh.ttc"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def main():
    img = Image.new("RGB", (W, H), BG_TOP)
    draw = ImageDraw.Draw(img, "RGBA")

    # 垂直渐变
    for y in range(H):
        t = y / H
        r = int(BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t)
        g = int(BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t)
        b = int(BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b))

    # 右侧青色光晕（柔和圆形叠加）
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W - 560, -180, W + 220, 600], fill=(6, 182, 212, 46))
    gd.ellipse([W - 380, 40, W + 60, 480], fill=(6, 182, 212, 34))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    draw = ImageDraw.Draw(img, "RGBA")

    # 左侧装饰：细网格点
    for gx in range(70, 430, 46):
        for gy in range(90, 560, 46):
            draw.ellipse([gx, gy, gx + 3, gy + 3], fill=(6, 182, 212, 70))

    # 顶部品牌条
    draw.rectangle([0, 0, W, 6], fill=ACCENT)

    # 主标题
    f_title = font(FONT_BOLD, 86)
    title = "攒点工具"
    tx, ty = 78, 208
    draw.text((tx, ty), title, font=f_title, fill=TEXT_MAIN)

    # 副标题（带竖线分隔）
    f_sub = font(FONT_BOLD, 56)
    sub = "| 资源分享社区"
    # 标题宽度
    tb = draw.textbbox((0, 0), title, font=f_title)
    sx = tx + (tb[2] - tb[0]) + 34
    draw.text((sx, ty + 26), sub, font=f_sub, fill=ACCENT)

    # 描述行
    f_desc = font(FONT_REG, 34)
    desc = "慢慢攒起来的 C 端实用工具集合 · 资源分享 / 简历 / 二维码 / 图片处理"
    draw.text((tx, ty + 140), desc, font=f_desc, fill=TEXT_SUB)

    # 底部域名行
    f_dom = font(FONT_REG, 30)
    draw.text((tx, H - 92), "fight4beauty.com", font=f_dom, fill=(110, 140, 165))

    # 左下青色短横线
    draw.rectangle([tx, H - 132, tx + 96, H - 126], fill=ACCENT)

    out = "frontApps/apps/admin/public/og-cover.png"
    img.convert("RGB").save(out, "PNG", optimize=True)
    print(f"已生成 {out} ({W}x{H})")


if __name__ == "__main__":
    main()
