#!/usr/bin/env python3
"""
将 4 张 4×2 赛后策略高光勋章图集（sheet_postmatch_medals_1..4.png / .webp）自动抠底、居中裁切为 32 张 256×256 透明 WebP 勋章。

用法：
  1. 按 docs/POSTMATCH_MEDALS_32_ART_PROMPTS.md 生成 4 张 4×2 图集，放入：
     apps/steam/assets/art/medal_sheets/
     命名为：
     sheet_postmatch_medals_1.png
     sheet_postmatch_medals_2.png
     sheet_postmatch_medals_3.png
     sheet_postmatch_medals_4.png
     （纯品红 #FF00FF 或透明底，4 列 × 2 行）
  2. 运行：
     python3 scripts/slice_medal_sheets.py
  3. 输出：
     apps/steam/assets/art/medals/medal_<id>.webp（共 32 张）
  4. 将 packages/game-ui/src/AssetLoader.ts 中 `postMatchMedalsAllReady` 置为 `true` 即可启用。
"""

import sys
from collections import deque
from pathlib import Path
from PIL import Image

MEDAL_SHEETS: list[tuple[str, list[str]]] = [
    (
        "sheet_postmatch_medals_1",
        [
            "late_winner",
            "comeback",
            "super_comeback",
            "blitz_start",
            "ten_men_win",
            "giant_killer",
            "exploit_goal",
            "exploit_surge",
        ],
    ),
    (
        "sheet_postmatch_medals_2",
        [
            "exploit_dribble",
            "exploit_tackle",
            "ult_clutch",
            "sub_impact",
            "hattrick",
            "brace",
            "goal_feast",
            "clinical",
        ],
    ),
    (
        "sheet_postmatch_medals_3",
        [
            "long_ranger",
            "set_piece",
            "tiki_taka",
            "chem_link",
            "trait_surge",
            "playmaker",
            "iron_lungs",
            "clean_sheet",
        ],
    ),
    (
        "sheet_postmatch_medals_4",
        [
            "gk_wall",
            "bus_parked",
            "clean_game",
            "valiant_lead",
            "valiant_close",
            "tactical_edge",
            "heroic_draw",
            "unlucky_xg",
        ],
    ),
]

ROOT = Path(__file__).resolve().parent.parent
SHEET_DIR = ROOT / "apps" / "steam" / "assets" / "art" / "medal_sheets"
OUT_DIR = ROOT / "apps" / "steam" / "assets" / "art" / "medals"
TARGET_SIZE = 256
PADDING_RATIO = 0.06


def is_bg_pixel(r: int, g: int, b: int, a: int, bg_rgb: tuple[int, int, int], tol: int = 58) -> bool:
    if a < 24:
        return True
    dr = r - bg_rgb[0]
    dg = g - bg_rgb[1]
    db = b - bg_rgb[2]
    return (dr * dr + dg * dg + db * db) <= tol * tol


def flood_remove_bg(cell: Image.Image) -> Image.Image:
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    opaque_corners = [c for c in corners if c[3] >= 24]
    if not opaque_corners:
        return rgba

    bg_rgb = (opaque_corners[0][0], opaque_corners[0][1], opaque_corners[0][2])
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if is_bg_pixel(r, g, b, a, bg_rgb):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if is_bg_pixel(r, g, b, a, bg_rgb):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, a = px[nx, ny]
                    if is_bg_pixel(r, g, b, a, bg_rgb):
                        visited[idx] = 1
                        q.append((nx, ny))

    # 轻度去除边缘品红溢色（anti-aliasing fringe）
    is_magenta = bg_rgb[0] > 200 and bg_rgb[2] > 200 and bg_rgb[1] < 60
    if is_magenta:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and r > 150 and b > 150 and g < 90 and (r + b - 2 * g) > 220:
                    px[x, y] = (0, 0, 0, 0)

    return rgba


def normalize_medal(cell: Image.Image) -> Image.Image:
    cleaned = flood_remove_bg(cell)
    bbox = cleaned.getbbox()
    if not bbox:
        return Image.new("RGBA", (TARGET_SIZE, TARGET_SIZE), (0, 0, 0, 0))
    cropped = cleaned.crop(bbox)
    cw, ch = cropped.size
    max_inner = int(TARGET_SIZE * (1 - PADDING_RATIO * 2))
    scale = min(max_inner / cw, max_inner / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (TARGET_SIZE, TARGET_SIZE), (0, 0, 0, 0))
    canvas.paste(resized, ((TARGET_SIZE - nw) // 2, (TARGET_SIZE - nh) // 2), resized)
    return canvas


def process_sheet(sheet_name: str, medal_ids: list[str]) -> int:
    src = None
    for ext in (".png", ".webp", ".jpg", ".jpeg"):
        cand = SHEET_DIR / f"{sheet_name}{ext}"
        if cand.exists():
            src = cand
            break
    if not src:
        print(f"[slice] skip (not found): {sheet_name}.png")
        return 0

    img = Image.open(src).convert("RGBA")
    w, h = img.size
    col_w = w / 4.0
    row_h = h / 2.0
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    count = 0
    for idx, medal_id in enumerate(medal_ids):
        col = idx % 4
        row = idx // 4
        x0 = int(round(col * col_w))
        y0 = int(round(row * row_h))
        x1 = int(round((col + 1) * col_w))
        y1 = int(round((row + 1) * row_h))
        cell = img.crop((x0, y0, x1, y1))
        out_img = normalize_medal(cell)
        out_path = OUT_DIR / f"medal_{medal_id}.webp"
        out_img.save(out_path, "WEBP", quality=90, method=6)
        count += 1
    print(f"[slice] {sheet_name}: {src.name} -> {count} medals")
    return count


def main() -> None:
    if not SHEET_DIR.exists():
        SHEET_DIR.mkdir(parents=True, exist_ok=True)
        print(f"Created {SHEET_DIR}. Put sheet_postmatch_medals_1..4.png (4x2 grid) there and re-run.")
        sys.exit(0)

    total = 0
    for sheet_name, medal_ids in MEDAL_SHEETS:
        total += process_sheet(sheet_name, medal_ids)
    print(f"[slice] Done! Total sliced medals: {total}/32 -> {OUT_DIR}")


if __name__ == "__main__":
    main()
