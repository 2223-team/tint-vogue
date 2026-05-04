import random
import math

MST_HEX = {
    1: "#f6ede4",
    2: "#f3e7db",
    3: "#f7ead0",
    4: "#eadaba",
    5: "#d7bd96",
    6: "#a07850",
    7: "#825c43",
    8: "#604134",
    9: "#3a312a",
    10: "#292420",
}

# ========================
# COLOR UTILS
# ========================

def hex_to_rgb(hex_color):
    hex_color = hex_color.replace("#", "")
    return tuple(int(hex_color[i:i+2], 16) for i in (0, 2, 4))


def rgb_to_hex(r, g, b):
    return "#{:02x}{:02x}{:02x}".format(r, g, b)


def rgb_to_hsl(r, g, b):
    r, g, b = r/255, g/255, b/255
    max_c, min_c = max(r, g, b), min(r, g, b)
    l = (max_c + min_c) / 2

    if max_c == min_c:
        return 0, 0, l*100

    d = max_c - min_c
    s = d / (2 - max_c - min_c) if l > 0.5 else d / (max_c + min_c)

    if max_c == r:
        h = (g - b)/d + (6 if g < b else 0)
    elif max_c == g:
        h = (b - r)/d + 2
    else:
        h = (r - g)/d + 4

    h /= 6
    return h*360, s*100, l*100


def hsl_to_rgb(h, s, l):
    s /= 100
    l /= 100

    c = (1 - abs(2*l - 1)) * s
    x = c * (1 - abs((h/60) % 2 - 1))
    m = l - c/2

    if h < 60:
        r, g, b = c, x, 0
    elif h < 120:
        r, g, b = x, c, 0
    elif h < 180:
        r, g, b = 0, c, x
    elif h < 240:
        r, g, b = 0, x, c
    elif h < 300:
        r, g, b = x, 0, c
    else:
        r, g, b = c, 0, x

    return int((r+m)*255), int((g+m)*255), int((b+m)*255)


# ========================
# CORE
# ========================

def get_base_color(top3):
    r = g = b = 0
    for t in top3:
        pr = t["probability"]
        cr, cg, cb = hex_to_rgb(MST_HEX[t["mst"]])
        r += cr * pr
        g += cg * pr
        b += cb * pr

    return rgb_to_hsl(r, g, b)


def rand_range(a, b):
    return random.uniform(a, b)


def generate_variant(base, kind="primary", undertone="neutral"):
    if kind == "primary":
        h_range, s_range, l_range = 20, 15, 15
    elif kind == "secondary":
        h_range, s_range, l_range = 35, 20, 20
    else:
        h_range, s_range, l_range = 60, 30, 25

    h = (base[0] + rand_range(-h_range, h_range)) % 360
    s = base[1] + rand_range(-s_range, s_range)
    l = base[2] + rand_range(-l_range, l_range)

    # 🎯 UNDERTONE BIAS
    if undertone == "warm":
        if not (0 <= h <= 60):
            h = (h * 0.7 + 30 * 0.3)
        s += 5

    elif undertone == "cool":
        if not (180 <= h <= 300):
            h = (h * 0.7 + 240 * 0.3)
        l += 3

    # clamp
    s = max(20, min(90, s))
    l = max(20, min(85, l))

    r, g, b = hsl_to_rgb(h, s, l)
    return rgb_to_hex(r, g, b)


def color_distance(c1, c2):
    r1, g1, b1 = hex_to_rgb(c1)
    r2, g2, b2 = hex_to_rgb(c2)
    return math.sqrt((r1-r2)**2 + (g1-g2)**2 + (b1-b2)**2)


def generate_group(base, count, kind, undertone):
    results = []

    while len(results) < count:
        c = generate_variant(base, kind, undertone)

        if all(color_distance(c, x) > 25 for x in results):
            results.append(c)

    return results


def generate_palette(top3, undertone):
    base = get_base_color(top3)

    return {
        "primary": generate_group(base, 3, "primary", undertone),
        "secondary": generate_group(base, 3, "secondary", undertone),
        "accent": generate_group(base, 2, "accent", undertone),
    }