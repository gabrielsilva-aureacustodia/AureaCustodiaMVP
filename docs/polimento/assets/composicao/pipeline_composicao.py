import os
import math
import cv2
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

COMP_DIR = r"C:\dev\AureaCustodiaMVP-assets\docs\polimento\assets\composicao"
MOEDAS_SRC_DIR = r"C:\dev\AureaCustodiaMVP-assets\public\moedas"

os.makedirs(COMP_DIR, exist_ok=True)

def prepare_recorte(src_name, out_name):
    src_path = os.path.join(MOEDAS_SRC_DIR, src_name)
    out_path = os.path.join(COMP_DIR, out_name)
    img = Image.open(src_path).convert("RGBA")
    img.save(out_path, "PNG")
    print(f"Recorte salvo: {out_path}")
    return out_path

def transform_perspective(img_path):
    # CORREÇÃO CRUCIAL RODADA 3B: cv2.imread lê em BGRA -> converter imediatamente para RGBA!
    img_bgra = cv2.imread(img_path, cv2.IMREAD_UNCHANGED)
    img_rgba = cv2.cvtColor(img_bgra, cv2.COLOR_BGRA2RGBA)
    
    h, w = img_rgba.shape[:2]
    
    # Rotação de 35° vertical (compressão horizontal: cos(35°) ≈ 0.819)
    # Rotação de 10° horizontal (inclinação trapezoidal sutil)
    cos_v = math.cos(math.radians(35)) # ~0.819
    sin_h = math.sin(math.radians(10)) # ~0.173
    
    src_pts = np.float32([
        [0, 0],
        [w, 0],
        [w, h],
        [0, h]
    ])
    
    mid_x = w / 2.0
    mid_y = h / 2.0
    
    half_w = (w * cos_v) / 2.0
    half_h = h / 2.0
    
    trap_top = half_w * (1.0 - sin_h * 0.4)
    trap_bot = half_w * (1.0 + sin_h * 0.4)
    
    dst_pts = np.float32([
        [mid_x - trap_top, mid_y - half_h + 20],
        [mid_x + trap_top, mid_y - half_h - 10],
        [mid_x + trap_bot, mid_y + half_h - 20],
        [mid_x - trap_bot, mid_y + half_h + 10]
    ])
    
    matrix = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped_rgba = cv2.warpPerspective(img_rgba, matrix, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_CONSTANT, borderValue=(0,0,0,0))
    return Image.fromarray(warped_rgba, "RGBA")

def build_3d_coin(face_img):
    w, h = face_img.size
    
    # Bordo por empilhamento de camadas deslocadas (já em RGBA com cores perfeitas)
    bordo_canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    r, g, b, a = face_img.split()
    
    num_camadas = 12
    for i in range(num_camadas, 0, -1):
        dx = int(round(i * 0.8))
        dy = int(round(i * 0.8))
        factor = 1.0 - (0.15 + (i / num_camadas) * 0.30)
        
        r_dark = r.point(lambda p: int(p * factor))
        g_dark = g.point(lambda p: int(p * factor))
        b_dark = b.point(lambda p: int(p * factor))
        layer = Image.merge("RGBA", (r_dark, g_dark, b_dark, a))
        bordo_canvas.paste(layer, (dx, dy), layer)
        
    coin_3d = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    coin_3d.paste(bordo_canvas, (0, 0), bordo_canvas)
    
    # Iluminação soft light suave na face em ouro quente (#f2dc95 a 18%)
    lx, ly = w * 0.3, h * 0.25
    y_coords, x_coords = np.ogrid[:h, :w]
    dists = np.sqrt((x_coords - lx)**2 + (y_coords - ly)**2)
    
    light_arr = np.zeros((h, w, 4), dtype=np.uint8)
    gold_alpha = np.clip((1.0 - dists / (w * 0.6)) * 46, 0, 46).astype(np.uint8)
    dark_alpha = np.clip(((x_coords + y_coords) / (w + h) - 0.4) * 50, 0, 31).astype(np.uint8)
    
    light_arr[:, :, 0] = 242
    light_arr[:, :, 1] = 220
    light_arr[:, :, 2] = 149
    light_arr[:, :, 3] = gold_alpha
    gold_light = Image.fromarray(light_arr, "RGBA")
    
    dark_arr = np.zeros((h, w, 4), dtype=np.uint8)
    dark_arr[:, :, 3] = dark_alpha
    dark_shade = Image.fromarray(dark_arr, "RGBA")
    
    face_lit = Image.alpha_composite(face_img, gold_light)
    face_lit = Image.alpha_composite(face_lit, dark_shade)
    face_lit.putalpha(a)
    
    coin_3d.paste(face_lit, (0, 0), face_lit)
    return coin_3d

r1 = prepare_recorte("moeda-entrega-da-bandeira-2012.png", "moeda-bandeira-recorte.png")
r2 = prepare_recorte("moeda-direitos-humanos-1998.png", "moeda-direitos-humanos-recorte.png")

w1 = transform_perspective(r1)
c1 = build_3d_coin(w1)
c1.save(os.path.join(COMP_DIR, "moeda-bandeira-3d-3_4.png"))
print("Moeda Bandeira 3D salva com cores RGBA corrigidas!")

w2 = transform_perspective(r2)
c2 = build_3d_coin(w2)
c2.save(os.path.join(COMP_DIR, "moeda-direitos-humanos-3d-3_4.png"))
print("Moeda Direitos Humanos 3D salva com cores RGBA corrigidas!")
