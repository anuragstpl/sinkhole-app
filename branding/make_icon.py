# Sinkhole City's icon: a dark hole in a street, a yellow taxi tipping in, on violet.
import cairosvg

BG = "#6C3CE0"

def art(scale=1.0, mono=False, ground=True):
    s = scale
    X = lambda v: 512 + (v - 512) * s
    W = lambda v: v * s
    p = []
    if ground and not mono:
        # a street tile, slightly turned
        p.append(f'<g transform="rotate(-8 512 560)"><rect x="{X(150)}" y="{X(250)}" width="{W(724)}" height="{W(620)}" rx="{W(90)}" fill="#8ED07A"/>'
                 f'<rect x="{X(150)}" y="{X(470)}" width="{W(724)}" height="{W(200)}" fill="#5A5D66"/>'
                 f'<rect x="{X(230)}" y="{X(562)}" width="{W(90)}" height="{W(16)}" rx="{W(8)}" fill="#fff"/><rect x="{X(700)}" y="{X(562)}" width="{W(90)}" height="{W(16)}" rx="{W(8)}" fill="#fff"/></g>')
    ink = "#ffffff" if mono else None
    # the hole
    if mono:
        p.append(f'<ellipse cx="{X(512)}" cy="{X(600)}" rx="{W(250)}" ry="{W(140)}" fill="none" stroke="#ffffff" stroke-width="{W(44)}"/>')
    else:
        p.append(f'<ellipse cx="{X(512)}" cy="{X(585)}" rx="{W(250)}" ry="{W(150)}" fill="#14101f"/>')
    if not mono:
        p.append(f'<ellipse cx="{X(512)}" cy="{X(585)}" rx="{W(250)}" ry="{W(150)}" fill="none" stroke="#B794F6" stroke-width="{W(16)}"/>')
        p.append(f'<ellipse cx="{X(512)}" cy="{X(610)}" rx="{W(200)}" ry="{W(100)}" fill="#05040a"/>')
    # taxi tipping in
    car = "#ffffff" if mono else "#F6C90E"
    win = BG if mono else "#3c5a78"
    p.append(f'<g transform="rotate(28 {X(560)} {X(470)})">'
             f'<rect x="{X(420)}" y="{X(390)}" width="{W(280)}" height="{W(120)}" rx="{W(26)}" fill="{car}"/>'
             f'<rect x="{X(470)}" y="{X(330)}" width="{W(170)}" height="{W(80)}" rx="{W(20)}" fill="{car}"/>'
             f'<rect x="{X(490)}" y="{X(345)}" width="{W(60)}" height="{W(52)}" rx="{W(8)}" fill="{win}"/><rect x="{X(562)}" y="{X(345)}" width="{W(60)}" height="{W(52)}" rx="{W(8)}" fill="{win}"/>'
             f'<rect x="{X(530)}" y="{X(300)}" width="{W(54)}" height="{W(30)}" rx="{W(8)}" fill="{"#ffffff" if mono else "#2b2b30"}"/>'
             f'<circle cx="{X(480)}" cy="{X(515)}" r="{W(38)}" fill="{"#ffffff" if mono else "#2b2b30"}"/><circle cx="{X(640)}" cy="{X(515)}" r="{W(38)}" fill="{"#ffffff" if mono else "#2b2b30"}"/></g>')
    return "".join(p)

def svg(body, bg=None):
    b = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{b}{body}</svg>'

files = {"icon.svg": svg(art(1.0), BG), "icon-fg.svg": svg(art(0.66)), "icon-bg.svg": svg("", BG), "icon-mono.svg": svg(art(0.66, mono=True, ground=False))}
for name, content in files.items():
    open(name, "w").write(content)
    cairosvg.svg2png(bytestring=content.encode(), write_to=name.replace(".svg", ".png"), output_width=1024, output_height=1024)
cairosvg.svg2png(bytestring=files["icon.svg"].encode(), write_to="play-icon-512.png", output_width=512, output_height=512)
print("ok")
