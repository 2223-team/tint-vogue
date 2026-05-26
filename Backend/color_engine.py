import math

# ========================
# MST HEX REFERENCE
# ========================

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
# SEASONAL PALETTES
# curated colors that COMPLEMENT each season
# not skin tone colors — outfit colors
# ========================

SEASONAL_PALETTES = {
    "spring": {
        "label": "Spring",
        "description": "Warm & Light — fresh, bright, warm-toned colors",
        "colors": [
            "#F4A261",  # warm orange
            "#E76F51",  # coral
            "#F9C74F",  # warm yellow
            "#90BE6D",  # warm green
            "#F4E1C1",  # ivory cream
            "#D4845A",  # camel
            "#F7C59F",  # peach
            "#E8A87C",  # apricot
        ],
    },
    "summer": {
        "label": "Summer",
        "description": "Cool & Light — soft, muted, cool-toned colors",
        "colors": [
            "#A8DADC",  # powder blue
            "#C77DFF",  # lavender
            "#E0BBE4",  # soft lilac
            "#F2B5D4",  # soft pink
            "#B5C7D3",  # dusty blue
            "#C9B8B8",  # mauve
            "#A7C4BC",  # sage
            "#D4B8C7",  # dusty rose
        ],
    },
    "autumn": {
        "label": "Autumn",
        "description": "Warm & Deep — rich, earthy, warm-toned colors",
        "colors": [
            "#BC4B27",  # rust
            "#6B4226",  # chocolate brown
            "#8B9556",  # olive
            "#D4702A",  # burnt orange
            "#C1440E",  # terracotta
            "#8D6346",  # warm brown
            "#5C4033",  # deep mocha
            "#A0522D",  # sienna
        ],
    },
    "winter": {
        "label": "Winter",
        "description": "Cool & Deep — bold, clear, cool-toned colors",
        "colors": [
            "#1B2A4A",  # navy
            "#2D6A4F",  # emerald
            "#7B1E3A",  # burgundy
            "#1A1A2E",  # deep charcoal
            "#F0F0F0",  # pure white
            "#4A0E2E",  # deep plum
            "#0D3B66",  # royal blue
            "#2C3E50",  # dark slate
        ],
    },
}

# ========================
# COLOR UTILS
# ========================

def hex_to_rgb(hex_color):
    hex_color = hex_color.replace("#", "")
    return tuple(int(hex_color[i:i+2], 16) for i in (0, 2, 4))


def rgb_to_hex(r, g, b):
    return "#{:02x}{:02x}{:02x}".format(int(r), int(g), int(b))


def color_distance(c1, c2):
    r1, g1, b1 = hex_to_rgb(c1)
    r2, g2, b2 = hex_to_rgb(c2)
    return math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2)


# ========================
# SEASON DETERMINATION
# ========================

def determine_season(mst: int, undertone: str) -> str:
    """
    Combines MST depth + undertone to determine season.
    
    MST 1-5  = Light
    MST 6-10 = Deep

    warm  + light = spring
    cool  + light = summer
    warm  + deep  = autumn
    cool  + deep  = winter
    neutral leans based on depth
    """
    is_light = mst <= 5

    if undertone == "warm":
        return "spring" if is_light else "autumn"
    elif undertone == "cool":
        return "summer" if is_light else "winter"
    else:
        # neutral: lean summer if light, autumn if deep
        return "summer" if is_light else "autumn"


# ========================
# PALETTE GENERATION
# ========================

def get_base_color(top3):
    """Weighted average of top3 MST hex colors."""
    r = g = b = 0
    for t in top3:
        pr = t["probability"]
        cr, cg, cb = hex_to_rgb(MST_HEX[t["mst"]])
        r += cr * pr
        g += cg * pr
        b += cb * pr
    return rgb_to_hex(r, g, b)


def pick_distinct(colors: list, count: int, exclude: list = []) -> list:
    """
    Pick `count` colors from the list that are:
    - distinct from each other (distance > 40)
    - distinct from already picked colors in `exclude`
    """
    picked = []
    for c in colors:
        if len(picked) >= count:
            break
        far_from_picked = all(color_distance(c, p) > 60 for p in picked)
        far_from_exclude = all(color_distance(c, e) > 60 for e in exclude)
        if far_from_picked and far_from_exclude:
            picked.append(c)

    # fallback: if not enough distinct colors, just fill from remaining
    if len(picked) < count:
        for c in colors:
            if c not in picked and len(picked) < count:
                picked.append(c)

    return picked[:count]


def generate_palette(top3, undertone, mst):
    season = determine_season(mst, undertone)
    season_data = SEASONAL_PALETTES[season]
    colors = season_data["colors"]

    # split into thirds for primary/secondary/accent
    # primary: first 3 (most representative)
    # secondary: next 3
    # accent: last 2 (most contrasting)
    primary = pick_distinct(colors[0:4], 3)
    secondary = pick_distinct(colors[2:6], 3, exclude=primary)
    accent = pick_distinct(colors[5:8], 2, exclude=primary + secondary)

    return {
        "season": season,
        "season_label": season_data["label"],
        "season_description": season_data["description"],
        "primary": primary,
        "secondary": secondary,
        "accent": accent,
        "full_palette": colors,
    }