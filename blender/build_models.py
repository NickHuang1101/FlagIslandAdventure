"""Build every 3D model used by 旗子島勇者 and export them as glTF binaries.

Run with Blender (GUI not needed):

    blender --background --python blender/build_models.py
    # or, with the `bpy` wheel from PyPI (Python 3.13):
    python blender/build_models.py

Outputs:
    public/models/world.glb       islands, buildings, boats and map props
    public/models/characters.glb  hero, chef hero and the nine monsters
    public/models/furniture.glb   furniture, props and villagers for the walkable rooms
    public/models/games.glb       props for the flag island mini games

Every model is a single top-level object whose name is the key the
Three.js code looks up (see src/three/models.js).  Children whose name
contains "_spin" are rotated by the game (windmill blades, propellers).
Blender is Z-up with -Y as "front"; the glTF exporter converts this to
Y-up with +Z as front, which is what the Three.js scenes expect.
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bpy  # must come first: the PyPI bpy wheel provides bmesh/mathutils
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "models"

# ---------------------------------------------------------------- helpers


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_color(value: str):
    value = value.lstrip("#")
    rgb = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [srgb_to_linear(c) for c in rgb] + [1.0]


_materials: dict[str, bpy.types.Material] = {}


def mat(color: str, rough: float = 0.75, emit: float = 0.0, metal: float = 0.0):
    key = f"{color}-{rough}-{emit}-{metal}"
    if key in _materials:
        return _materials[key]
    m = bpy.data.materials.new(name="m_" + color.lstrip("#") + ("_glow" if emit else ""))
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True  # Blender 5+ always uses nodes
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_color(color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = hex_color(color)
        bsdf.inputs["Emission Strength"].default_value = emit
    _materials[key] = m
    return m


def _finish(obj, color, scale, rot, rough=0.75, emit=0.0, smooth=False):
    obj.scale = scale
    obj.rotation_euler = [math.radians(a) for a in rot]
    if color:
        obj.data.materials.append(mat(color, rough, emit))
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def box(color, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    return _finish(bpy.context.active_object, color, size, rot, **kw)


def ball(color, loc=(0, 0, 0), r=1.0, scale=(1, 1, 1), rot=(0, 0, 0), seg=14, rings=8, **kw):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg, ring_count=rings, location=loc)
    kw.setdefault("smooth", True)
    return _finish(bpy.context.active_object, color, scale, rot, **kw)


def cyl(color, loc=(0, 0, 0), r=1.0, depth=1.0, scale=(1, 1, 1), rot=(0, 0, 0), verts=12, **kw):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=loc)
    return _finish(bpy.context.active_object, color, scale, rot, **kw)


def cone(color, loc=(0, 0, 0), r1=1.0, r2=0.0, depth=1.0, scale=(1, 1, 1), rot=(0, 0, 0), verts=12, **kw):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=depth, vertices=verts, location=loc)
    return _finish(bpy.context.active_object, color, scale, rot, **kw)


def torus(color, loc=(0, 0, 0), R=1.0, r=0.25, scale=(1, 1, 1), rot=(0, 0, 0), seg=16, mseg=8, **kw):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg,
                                     minor_segments=mseg, location=loc)
    kw.setdefault("smooth", True)
    return _finish(bpy.context.active_object, color, scale, rot, **kw)


def star(color, loc=(0, 0, 0), r_out=1.0, r_in=0.45, depth=0.3, rot=(90, 0, 0), points=5, **kw):
    mesh = bpy.data.meshes.new("star")
    bm = bmesh.new()
    front, back = [], []
    for i in range(points * 2):
        a = math.pi / 2 + i * math.pi / points
        r = r_out if i % 2 == 0 else r_in
        front.append(bm.verts.new((r * math.cos(a), r * math.sin(a), depth / 2)))
        back.append(bm.verts.new((r * math.cos(a), r * math.sin(a), -depth / 2)))
    cf = bm.verts.new((0, 0, depth / 2 + depth * 0.4))
    cb = bm.verts.new((0, 0, -depth / 2 - depth * 0.4))
    n = len(front)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((cf, front[i], front[j]))
        bm.faces.new((cb, back[j], back[i]))
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("star", mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    return _finish(obj, color, (1, 1, 1), rot, **kw)


def sail(color, mast_x, z0, z1, length, thickness=0.015, sign=-1):
    """Vertical triangular sail hanging from a mast at x=mast_x, reaching along X."""
    mesh = bpy.data.meshes.new("sail")
    bm = bmesh.new()
    pts = [(mast_x, z0), (mast_x, z1), (mast_x + sign * length, z0)]
    front = [bm.verts.new((x, -thickness, z)) for x, z in pts]
    back = [bm.verts.new((x, thickness, z)) for x, z in pts]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    for i in range(3):
        j = (i + 1) % 3
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("sail", mesh)
    bpy.context.collection.objects.link(obj)
    return _finish(obj, color, (1, 1, 1), (0, 0, 0))


def wedge(color, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), **kw):
    """Triangular prism (roof / tent / flag) with the ridge along X."""
    mesh = bpy.data.meshes.new("wedge")
    bm = bmesh.new()
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2]
    v = [bm.verts.new(p) for p in [(-sx, -sy, 0), (-sx, sy, 0), (-sx, 0, sz),
                                     (sx, -sy, 0), (sx, sy, 0), (sx, 0, sz)]]
    bm.faces.new((v[0], v[2], v[1]))
    bm.faces.new((v[3], v[4], v[5]))
    bm.faces.new((v[0], v[3], v[5], v[2]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bm.faces.new((v[0], v[1], v[4], v[3]))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("wedge", mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    return _finish(obj, color, (1, 1, 1), rot, **kw)


def join(name: str, parts, children=()):
    """Join parts into one object called *name*; keep *children* as separate spinning parts."""
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    # Bake the location so the model's origin is the world origin (its base).
    obj.data.transform(obj.matrix_world)
    obj.matrix_world.identity()
    obj.name = name
    obj.data.name = name
    for child_name, child_parts, pivot in children:
        child = join_free(child_name, child_parts, pivot)
        child.parent = obj
    return obj


def join_free(name, parts, pivot):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.transform(obj.matrix_world)
    obj.matrix_world.identity()
    # Move the origin to the pivot so the game can spin it in place.
    obj.data.transform(__import__("mathutils").Matrix.Translation(-Vector(pivot)))
    obj.location = pivot
    obj.name = name
    obj.data.name = name
    return obj


def tube(color, points, r):
    """A smooth rounded tube through *points* (used for the smiling mouth)."""
    curve = bpy.data.curves.new("tube", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for pt, co in zip(spline.points, points):
        pt.co = (*co, 1)
    obj = bpy.data.objects.new("tube", curve)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    return _finish(obj, color, (1, 1, 1), (0, 0, 0), smooth=True)


def eyes(x, y, z, gap=0.18, r=0.11, pupil="#2b2140"):
    """Friendly cartoon eyes: glossy dark ovals with a sparkle, set into the face."""
    parts = []
    for side in (-1, 1):
        parts.append(ball(pupil, (x + side * gap, y + r * 0.35, z), r, scale=(0.85, 0.45, 1.15), seg=14, rings=8, rough=0.25))
        parts.append(ball("#ffffff", (x + side * gap - r * 0.28, y - r * 0.12, z + r * 0.4), r * 0.32, seg=8, rings=5, emit=0.4))
    return parts


def smile(x, y, z, w=0.16, color="#a8434f"):
    """A soft curved smile."""
    pts = [(x + w * math.cos(math.radians(a)), y, z + w * 0.5 * math.sin(math.radians(a))) for a in range(205, 340, 15)]
    return [tube(color, pts, max(w * 0.12, 0.01))]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _materials.clear()


def export(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    print("wrote", path, path.stat().st_size, "bytes")


# ---------------------------------------------------------------- world


SAND, GRASS, ROCK, WOOD = "#f6d88f", "#7cc957", "#5c9e7f", "#a46a3c"


def island_parts(r=1.0, grass=GRASS, sand=SAND, rock=ROCK):
    return [
        cyl(rock, (0, 0, -0.18), r * 1.08, 0.36, verts=11, scale=(1, 0.92, 1), rot=(0, 0, 7)),
        cyl(sand, (0, 0, 0.05), r, 0.22, verts=11, scale=(1, 0.9, 1), rot=(0, 0, 3)),
        cone(grass, (0, 0, 0.2), r * 0.86, r * 0.72, 0.16, verts=11, scale=(1, 0.88, 1), rot=(0, 0, 12)),
    ]


def palm(x, y, z=0.22, h=0.9, lean=10, s=1.0):
    h *= s
    parts = [cone(WOOD, (x, y, z + h / 2), 0.06 * s, 0.035 * s, h, verts=6, rot=(0, lean, 0))]
    top = (x + math.sin(math.radians(lean)) * h / 2, y, z + h)
    for i in range(5):
        a = i * 72
        parts.append(ball("#3fa34d", (top[0] + 0.15 * s * math.cos(math.radians(a)),
                                       top[1] + 0.15 * s * math.sin(math.radians(a)), top[2] - 0.03 * s),
                          0.16 * s, scale=(1.3, 0.45, 0.12), rot=(0, -12, a), seg=8, rings=5, smooth=False))
    parts.append(ball("#7a4a22", (top[0], top[1] - 0.04 * s, top[2] - 0.06 * s), 0.05 * s, seg=6, rings=4))
    return parts


def flower(x, y, z, petal="#ff8fc0", center="#ffd84d", s=1.0):
    parts = [cyl("#3f9c3b", (x, y, z + 0.12 * s), 0.018 * s, 0.24 * s, verts=5)]
    for i in range(5):
        a = math.radians(i * 72)
        parts.append(ball(petal, (x + 0.07 * s * math.cos(a), y + 0.07 * s * math.sin(a), z + 0.25 * s),
                          0.05 * s, scale=(1, 1, 0.5), seg=8, rings=4))
    parts.append(ball(center, (x, y, z + 0.27 * s), 0.04 * s, seg=8, rings=4))
    return parts


def build_world():
    reset_scene()
    top = 0.28  # grass height of the base island

    join("island", island_parts())
    join("island_big", island_parts(1.0, grass="#93d465") + palm(-0.62, 0.3, top, 0.75, s=0.6) + palm(0.66, 0.2, top, 0.6, -12, s=0.6))

    # Flag (cloth coloured per island state in the game).
    join("flag", [
        cyl("#ececec", (0, 0, 0.45), 0.025, 0.9, verts=6),
        ball("#ffd84d", (0, 0, 0.92), 0.045, seg=8, rings=4),
        wedge("#e8463c", (0.17, 0, 0.74), (0.3, 0.02, 0.2), rot=(0, 90, 0)),
    ])

    # --- element islands
    join("prop_cloud", [
        ball("#ffffff", (0, 0, 0.75), 0.3, scale=(1.3, 1, 0.8)),
        ball("#ffffff", (-0.32, 0.05, 0.65), 0.22),
        ball("#ffffff", (0.33, -0.02, 0.66), 0.24),
        ball("#e8f6ff", (0.1, 0.1, 0.92), 0.2),
        cyl("#d8eef8", (0, 0, 0.36), 0.05, 0.3, verts=6),
    ])
    blades = []
    for i in range(4):
        blades.append(box("#ffffff", (0, -0.2, 0.95), (0.08, 0.02, 0.42), rot=(0, i * 90, 0)))
        blades[-1].location = (0.21 * math.sin(math.radians(i * 90)), -0.24, 0.95 + 0.21 * math.cos(math.radians(i * 90)))
    blades.append(ball("#e8463c", (0, -0.25, 0.95), 0.05, seg=8, rings=4))
    join("prop_wind", [
        cone("#f2f2f2", (0, 0, 0.6), 0.18, 0.1, 0.8, verts=8),
        cone("#e8463c", (0, 0, 1.08), 0.15, 0.0, 0.2, verts=8),
        ball("#a7e07b", (0.45, 0.3, 0.32), 0.12, seg=8, rings=5),
    ], children=[("prop_wind_spin", blades, (0, -0.25, 0.95))])
    join("prop_fire", [
        cone("#8a5a45", (0, 0, 0.55), 0.55, 0.16, 0.66, verts=10),
        cone("#ff7a1a", (0, 0, 0.93), 0.17, 0.02, 0.22, verts=8, emit=1.2),
        cone("#ffd23f", (0.06, 0.02, 1.0), 0.08, 0.0, 0.2, verts=6, emit=1.5),
        ball("#ff9b3d", (0.25, -0.3, 0.42), 0.06, emit=1.0),
    ])
    join("prop_water", [
        cyl("#b9c4cf", (0, 0, 0.36), 0.32, 0.18, verts=12),
        cyl("#4fb8f0", (0, 0, 0.45), 0.27, 0.03, verts=12, rough=0.2),
        cyl("#b9c4cf", (0, 0, 0.62), 0.05, 0.4, verts=6),
        ball("#62c8ff", (0, 0, 0.86), 0.1, rough=0.15),
        ball("#9ee2ff", (0.12, -0.05, 0.6), 0.05, rough=0.15),
        ball("#9ee2ff", (-0.1, 0.08, 0.66), 0.05, rough=0.15),
    ])
    parts = []
    for (x, y, c) in [(-0.3, -0.2, "#ff8fc0"), (0.1, -0.35, "#ffd84d"), (0.35, 0.05, "#ff6f91"),
                      (-0.05, 0.25, "#c792ff"), (-0.4, 0.2, "#ffffff")]:
        parts += flower(x, y, top, c, s=1.6)
    join("prop_flower", parts)
    join("prop_night", [
        cyl("#2d3f66", (0, 0, 0.5), 0.03, 0.6, verts=6),
        ball("#fff3a8", (0, 0, 0.86), 0.12, emit=2.0),
        torus("#ffe36e", (0.35, 0.1, 0.9), 0.17, 0.06, rot=(90, 0, 30), emit=1.0),
        ball("#2e6b4a", (-0.35, 0.15, 0.48), 0.24, seg=10, rings=6),
        # four-leaf clover
        *[ball("#47c26a", (0.3 + 0.06 * math.cos(math.radians(a)), -0.3 + 0.06 * math.sin(math.radians(a)), top + 0.04),
               0.06, scale=(1, 1, 0.3), seg=8, rings=4) for a in (0, 90, 180, 270)],
    ])
    join("prop_music", [
        ball("#2d2a4a", (-0.12, 0, 0.42), 0.13, scale=(1.3, 1, 0.9)),
        box("#2d2a4a", (0.0, 0, 0.75), (0.05, 0.05, 0.62)),
        box("#2d2a4a", (0.12, 0, 1.0), (0.25, 0.05, 0.08), rot=(0, -20, 0)),
        *[box(c, (-0.45 + i * 0.12, -0.35, top + 0.03), (0.1, 0.18, 0.05)) for i, c in
          enumerate(["#ff6b6b", "#ffd84d", "#5fd17a", "#4fa8ff", "#c792ff"])],
    ])
    lolly = [cyl("#ffffff", (0, 0, 0.5), 0.03, 0.62, verts=6)]
    for i, c in enumerate(["#ff6fb0", "#ffffff", "#ff6fb0", "#ffffff"]):
        lolly.append(torus(c, (0, 0, 0.95), 0.25 - i * 0.065, 0.04, rot=(90, 0, 0)))
    lolly.append(ball("#ff6fb0", (0, 0, 0.95), 0.04))
    lolly += [ball("#ffcc4d", (0.35, -0.2, top + 0.06), 0.08, scale=(1.4, 1, 1)),
              ball("#7de0ff", (-0.35, -0.15, top + 0.06), 0.08, scale=(1.4, 1, 1))]
    join("prop_sweet", lolly)
    tree = [cyl(WOOD, (0, 0, 0.45), 0.07, 0.4, verts=7),
            ball("#46ad48", (0, 0, 0.8), 0.36, seg=10, rings=7)]
    for a, h in [(20, 0.85), (140, 0.7), (250, 0.9), (320, 0.68)]:
        tree.append(ball("#e8352b", (0.32 * math.cos(math.radians(a)), 0.32 * math.sin(math.radians(a)) - 0.05, h), 0.07))
    tree += [ball("#e8352b", (0.35, -0.3, top + 0.06), 0.07), box("#c98b4b", (-0.4, -0.25, top + 0.08), (0.22, 0.16, 0.14))]
    join("prop_fruit", tree)

    # --- bonus islands
    join("prop_jump", [
        star("#ffd23f", (0, 0, 0.8), 0.36, 0.16, 0.14, emit=0.6),
        star("#fff08a", (0.42, -0.2, 0.5), 0.12, 0.05, 0.08, emit=0.6),
        star("#fff08a", (-0.4, 0.1, 0.6), 0.1, 0.04, 0.08, emit=0.6),
        cyl("#d9b45a", (0, 0, 0.45), 0.03, 0.4, verts=6),
    ])
    wings = []
    for side in (-1, 1):
        wings.append(ball("#ff9be0", (side * 0.16, 0, 0.82), 0.16, scale=(1, 0.2, 1.1), rot=(0, side * 25, 0)))
        wings.append(ball("#8fd0ff", (side * 0.12, 0, 0.62), 0.1, scale=(1, 0.2, 1.1), rot=(0, -side * 25, 0)))
    wings.append(cyl("#3a2a3a", (0, 0, 0.72), 0.03, 0.32, verts=6))
    join("prop_butterfly", wings + flower(-0.35, -0.2, top, "#ffd84d", s=1.3) + flower(0.35, 0.1, top, "#ff6f91", s=1.3))
    hive = []
    for i, (r, z) in enumerate([(0.28, 0.4), (0.32, 0.55), (0.28, 0.7), (0.2, 0.83), (0.1, 0.93)]):
        hive.append(torus("#f2b51c", (0, 0, z), r * 0.8, 0.09, scale=(1, 1, 0.9)))
    hive += [ball("#f2b51c", (0, 0, 0.62), 0.25, scale=(1, 1, 1.3)), ball("#5a3a1a", (0, -0.24, 0.5), 0.07),
             ball("#ffd84d", (0.4, -0.2, 0.8), 0.06, scale=(1.3, 1, 1)), ball("#ffd84d", (-0.35, -0.3, 0.95), 0.06, scale=(1.3, 1, 1))]
    join("prop_honey", hive)
    camp = [wedge("#ff8a3d", (0.05, 0, top), (0.75, 0.6, 0.5)),
            wedge("#7a3b1a", (0.05, -0.31, top), (0.2, 0.02, 0.4))]
    for a in range(0, 180, 60):
        camp.append(cyl(WOOD, (-0.45, -0.35, top + 0.04), 0.025, 0.3, verts=5, rot=(90, 0, a)))
    camp += [cone("#ff7a1a", (-0.45, -0.35, top + 0.13), 0.08, 0, 0.2, verts=6, emit=1.5)]
    join("prop_camp", camp)
    join("prop_ocean", [
        cyl("#ff6f61", (0.0, 0, 0.45), 0.05, 0.5, verts=6, rot=(0, 15, 0)),
        cyl("#ff6f61", (0.1, 0, 0.5), 0.04, 0.4, verts=6, rot=(0, -30, 0)),
        cyl("#ff9a8b", (-0.1, 0.05, 0.42), 0.04, 0.35, verts=6, rot=(0, 30, 0)),
        cyl("#ffffff", (0.4, 0.15, 0.55), 0.02, 0.6, verts=5),
        box("#e8352b", (0.55, 0.15, 0.75), (0.28, 0.02, 0.18)),
        box("#ffffff", (0.55, 0.14, 0.75), (0.3, 0.025, 0.04), rot=(0, 32, 0)),
        ball("#ffe05c", (-0.4, -0.25, top + 0.08), 0.1, scale=(1, 1, 0.5)),
    ])
    car = [box("#e8352b", (0, 0, top + 0.17), (0.55, 0.3, 0.14)),
           box("#ffffff", (-0.05, 0, top + 0.28), (0.2, 0.22, 0.1)),
           box("#2d2a4a", (0.27, 0, top + 0.27), (0.05, 0.36, 0.04))]
    for x in (-0.18, 0.18):
        for y in (-0.17, 0.17):
            car.append(cyl("#222222", (x, y, top + 0.1), 0.085, 0.07, verts=10, rot=(90, 0, 0)))
    for x, y in [(-0.5, -0.3), (0.5, -0.35), (0.45, 0.35)]:
        car.append(cone("#ff8a00", (x, y, top + 0.1), 0.07, 0.0, 0.2, verts=8))
    join("prop_race", car)
    cookie = [cyl("#d99a4e", (0, 0, 0.55), 0.38, 0.1, verts=16, rot=(70, 0, 0))]
    for x, z in [(-0.12, 0.62), (0.13, 0.66), (0.02, 0.45), (0.18, 0.47), (-0.17, 0.44)]:
        cookie.append(ball("#4a2a14", (x, -0.07, z), 0.04, seg=6, rings=4))
    cookie += [box("#ffe3b3", (-0.45, 0.25, top + 0.15), (0.3, 0.3, 0.3)),
               wedge("#c2532f", (-0.45, 0.25, top + 0.3), (0.34, 0.36, 0.18)),
               cyl("#aaaaaa", (-0.36, 0.3, top + 0.48), 0.04, 0.16, verts=6)]
    join("prop_bakery", cookie)
    stall = [box(WOOD, (0, 0, top + 0.17), (0.7, 0.35, 0.34))]
    for x in (-0.32, 0.32):
        stall.append(cyl(WOOD, (x, 0.12, top + 0.45), 0.025, 0.6, verts=5))
    for i in range(6):
        stall.append(box("#e8352b" if i % 2 == 0 else "#ffffff", (-0.3 + i * 0.12, -0.02, top + 0.76), (0.12, 0.5, 0.04), rot=(20, 0, 0)))
    for i, c in enumerate(["#ffd84d", "#ff6fb0", "#7de0ff"]):
        stall.append(ball(c, (-0.2 + i * 0.2, -0.05, top + 0.39), 0.06))
    join("prop_market", stall)
    chest = [box("#9a5b2a", (0, 0, top + 0.14), (0.46, 0.3, 0.26)),
             cyl("#b5743a", (0, 0, top + 0.27), 0.15, 0.46, verts=12, rot=(0, 90, 0), scale=(1, 1, 1)),
             box("#ffd23f", (0, -0.155, top + 0.22), (0.08, 0.02, 0.12))]
    for x, y in [(-0.45, -0.3), (0.45, 0.25)]:
        chest += [box("#c0392b", (x, y, top + 0.01), (0.2, 0.04, 0.02), rot=(0, 0, 45)),
                  box("#c0392b", (x, y, top + 0.01), (0.2, 0.04, 0.02), rot=(0, 0, -45))]
    chest.append(cyl("#e0e0e0", (0.35, 0.3, top + 0.15), 0.02, 0.3, verts=5, rot=(0, 20, 0)))
    join("prop_treasure", chest)

    # --- places
    hotel = [box("#fff2d6", (0, 0.05, top + 0.3), (0.9, 0.5, 0.6)),
             box("#e86f5a", (0, 0.05, top + 0.62), (0.98, 0.58, 0.06)),
             box("#fff2d6", (0, 0.05, top + 0.85), (0.3, 0.3, 0.44)),
             cone("#e86f5a", (0, 0.05, top + 1.17), 0.26, 0, 0.22, verts=4, rot=(0, 0, 45)),
             cyl("#ffffff", (0, -0.11, top + 0.88), 0.11, 0.02, verts=16, rot=(90, 0, 0)),
             box("#2d2a4a", (0, -0.125, top + 0.91), (0.015, 0.01, 0.08)),
             box("#2d2a4a", (0.03, -0.125, top + 0.88), (0.06, 0.01, 0.015)),
             box("#7a4a22", (0, -0.21, top + 0.12), (0.16, 0.02, 0.24))]
    for x in (-0.3, -0.15, 0.15, 0.3):
        for z in (0.2, 0.42):
            hotel.append(box("#7fd3ff", (x, -0.205, top + z), (0.09, 0.02, 0.1), rough=0.2))
    join("prop_hotel", hotel + palm(0.62, 0.3, top, 0.6, s=0.5))
    home = [box("#ffe9c7", (0, 0, top + 0.2), (0.5, 0.4, 0.4)),
            wedge("#d8553a", (0, 0, top + 0.4), (0.6, 0.5, 0.3)),
            box("#7a4a22", (0.06, -0.205, top + 0.12), (0.12, 0.02, 0.22)),
            box("#7fd3ff", (-0.14, -0.205, top + 0.24), (0.1, 0.02, 0.1)),
            cyl("#9a9a9a", (0.17, 0.08, top + 0.62), 0.04, 0.18, verts=6)]
    join("prop_home", home + flower(-0.4, -0.25, top, "#ff8fc0") + flower(0.38, -0.25, top, "#ffd84d"))
    join("prop_dig", [
        cyl("#9a9a9a", (0.15, -0.05, top + 0.3), 0.025, 0.55, verts=6, rot=(0, -20, 0)),
        box("#9a9a9a", (0.24, -0.05, top + 0.04), (0.14, 0.02, 0.16), rot=(0, -20, 0)),
        cone("#c8a060", (-0.15, 0.0, top), 0.2, 0.05, 0.12, verts=8),
        box("#c0392b", (-0.15, -0.3, top + 0.01), (0.2, 0.04, 0.02), rot=(0, 0, 45)),
        box("#c0392b", (-0.15, -0.3, top + 0.01), (0.2, 0.04, 0.02), rot=(0, 0, -45)),
    ])

    # --- boats
    def hull(color, length, width, height, z=0.0):
        return [box(color, (0, 0, z + height / 2), (length, width, height)),
                cone(color, (length / 2 + 0.08, 0, z + height / 2), width * 0.7, 0.0, 0.2,
                     verts=4, rot=(0, 90, 45))]

    join("sailboat", [
        *hull("#ffffff", 0.7, 0.3, 0.16),
        box("#3a7bd5", (0, 0, 0.03), (0.72, 0.31, 0.06)),
        cyl(WOOD, (0, 0, 0.55), 0.02, 0.8, verts=6),
        sail("#ffffff", 0.02, 0.24, 0.92, 0.42),
        sail("#ffffff", 0.06, 0.24, 0.78, 0.26, sign=1),
        sail("#ff5a5a", 0.0, 0.84, 0.96, 0.14, sign=1),
    ])
    join("canoe", [
        ball(WOOD, (0, 0, 0.06), 0.4, scale=(1, 0.32, 0.25), seg=12, rings=6),
        box("#7a4a22", (0, 0, 0.1), (0.05, 0.25, 0.03)),
        cyl("#d9b45a", (0.1, 0.05, 0.22), 0.015, 0.5, verts=5, rot=(30, 50, 0)),
        ball("#ffd23f", (-0.15, 0, 0.14), 0.05, emit=1.2),
    ])
    ship = [*hull("#8b4b23", 1.3, 0.5, 0.3),
            box("#5e3317", (-0.55, 0, 0.38), (0.25, 0.5, 0.18))]
    for x, h in [(-0.2, 1.0), (0.3, 0.85)]:
        ship += [cyl(WOOD, (x, 0, 0.3 + h / 2), 0.03, h, verts=6),
                 box("#fff8e8", (x, 0, 0.45 + h / 2), (0.03, 0.55, h * 0.55))]
    ship += [box("#ffd23f", (0.0, -0.26, 0.2), (0.3, 0.02, 0.06)),
             box("#222222", (-0.2, 0, 1.36), (0.02, 0.12, 0.08))]
    join("ship", ship)
    join("speedboat", [
        box("#ffffff", (0, 0, 0.07), (0.4, 0.17, 0.12)),
        cone("#ffffff", (0.24, 0, 0.07), 0.12, 0, 0.12, verts=4, rot=(0, 90, 45)),
        box("#4fa8ff", (-0.03, 0, 0.17), (0.14, 0.14, 0.08)),
    ])
    join("fish", [
        ball("#ff9b3d", (0, 0, 0), 0.12, scale=(1.4, 0.55, 0.85)),
        cone("#ff9b3d", (-0.2, 0, 0), 0.09, 0, 0.12, verts=4, rot=(0, 90, 0), scale=(1, 0.3, 1)),
        ball("#ffffff", (0.1, -0.05, 0.03), 0.025, seg=6, rings=4),
    ])
    join("whirl", [torus("#c0eff8", (0, 0, 0), 0.3 - i * 0.09, 0.025, rot=(0, 0, i * 25), seg=20, mseg=4) for i in range(3)])
    join("buoy", [cyl("#ffffff", (0, 0, 0.08), 0.12, 0.16, verts=10),
                  cyl("#e8352b", (0, 0, 0.2), 0.1, 0.08, verts=10),
                  cone("#e8352b", (0, 0, 0.32), 0.08, 0.0, 0.18, verts=8)])

    # sea life for a lively ocean: dolphin (front -Y), seagull (wings flap in JS), duck, lighthouse
    join("dolphin", [
        ball("#6fa8dc", (0, 0, 0.3), 0.3, scale=(0.75, 1.9, 0.8), seg=24, rings=14),
        ball("#dbeeff", (0, -0.05, 0.2), 0.22, scale=(0.7, 1.7, 0.6)),
        ball("#6fa8dc", (0, -0.6, 0.26), 0.11, scale=(0.8, 1.4, 0.7)),
        cone("#5b93c8", (0, 0.1, 0.6), 0.14, 0.02, 0.3, verts=12, rot=(-25, 0, 0), scale=(0.35, 1, 1), smooth=True),
        cone("#5b93c8", (0, 0.66, 0.3), 0.08, 0.02, 0.22, verts=10, rot=(-90, 0, 0), smooth=True),
        ball("#5b93c8", (0, 0.78, 0.3), 0.12, scale=(1.6, 0.4, 0.25)),
        *[ball("#5b93c8", (sx * 0.24, -0.15, 0.18), 0.09, scale=(1.4, 0.6, 0.25), rot=(0, sx * 30, 0)) for sx in (-1, 1)],
        *eyes(0, -0.42, 0.4, gap=0.13, r=0.04), *smile(0, -0.6, 0.27, w=0.05),
    ])
    join("gull", [
        ball("#ffffff", (0, 0, 0), 0.12, scale=(0.8, 1.8, 0.8)),
        ball("#ffffff", (0, -0.2, 0.06), 0.08),
        cone("#ffb33a", (0, -0.3, 0.05), 0.025, 0.0, 0.08, verts=6, rot=(90, 0, 0)),
        *eyes(0, -0.26, 0.09, gap=0.04, r=0.015),
        cone("#cfd8dc", (0, 0.24, 0), 0.07, 0.0, 0.14, verts=6, rot=(-90, 0, 0), scale=(1, 1, 0.3)),
    ], children=[
        ("gull_wing_l", [ball("#e6eef2", (-0.22, 0, 0.02), 0.2, scale=(1.2, 0.45, 0.08)),
                         ball("#455a64", (-0.4, 0.02, 0.02), 0.06, scale=(1, 0.8, 0.3))], (-0.05, 0, 0.02)),
        ("gull_wing_r", [ball("#e6eef2", (0.22, 0, 0.02), 0.2, scale=(1.2, 0.45, 0.08)),
                         ball("#455a64", (0.4, 0.02, 0.02), 0.06, scale=(1, 0.8, 0.3))], (0.05, 0, 0.02)),
    ])
    join("duck", [
        ball("#ffd23f", (0, 0, 0.15), 0.18, scale=(1, 1.3, 0.8), seg=18, rings=10),
        ball("#ffd23f", (0, -0.16, 0.32), 0.11),
        ball("#ff8a3d", (0, -0.27, 0.3), 0.05, scale=(1.2, 1, 0.5)),
        *eyes(0, -0.24, 0.36, gap=0.05, r=0.02),
    ])
    join("lighthouse", [
        cyl("#8a96a6", (0, 0, 0.1), 0.45, 0.2, verts=16),
        cone("#ffffff", (0, 0, 0.9), 0.3, 0.22, 1.6, verts=16, smooth=True),
        *[cyl("#e8352b", (0, 0, z), 0.3 - (z - 0.1) * 0.05, 0.22, verts=16, smooth=True) for z in (0.5, 1.1)],
        cyl("#ffe36e", (0, 0, 1.82), 0.2, 0.25, verts=12, emit=1.5),
        cone("#e8352b", (0, 0, 2.1), 0.27, 0.0, 0.3, verts=12),
    ])
    export(OUT / "world.glb")


# ---------------------------------------------------------------- characters


SKIN = "#ffd9bf"
CHEEK = "#ff9aa8"
INK = "#2b2140"


def on_head(center, R, yaw, pitch, out=0.0):
    """A point on the head sphere; yaw turns right of the face, pitch looks up."""
    y, p = math.radians(yaw), math.radians(pitch)
    d = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)))
    return tuple(Vector(center) + d * (R + out)), (pitch, yaw)


def decal(color, center, R, yaw, pitch, r, flat=0.32, tall=1.0, wide=1.0, out=0.0, **kw):
    """A flattened ellipsoid lying on the head surface (eyes, cheeks, mouth)."""
    loc, (p, y) = on_head(center, R, yaw, pitch, out)
    return ball(color, loc, r, scale=(wide, flat, tall), rot=(-p, 0, y), seg=16, rings=10, **kw)


def cute_face(center, R, ears=SKIN, frown=False, eye=INK, mouth="#c8505a", nose=True):
    parts = []
    for side in (-1, 1):
        # big glossy eyes: a dark oval resting on the face with two sparkles
        parts.append(decal(eye, center, R, side * 21, -6, R * 0.2, flat=0.35, tall=1.25, wide=0.95, rough=0.25))
        parts.append(decal("#ffffff", center, R, side * 21 - 4, 1, R * 0.075, flat=0.5, out=R * 0.06, emit=0.4))
        parts.append(decal("#ffffff", center, R, side * 21 + 4, -12, R * 0.035, flat=0.5, out=R * 0.06, emit=0.4))
        # rosy cheeks
        parts.append(decal(CHEEK, center, R, side * 40, -22, R * 0.16, flat=0.25, tall=0.65, wide=1.1, out=-R * 0.02))
        if ears:
            loc, _ = on_head(center, R, side * 88, -6, -R * 0.08)
            parts.append(ball(ears, loc, R * 0.2, scale=(0.55, 1, 1)))
    # small smiling mouth
    pts = []
    for i in range(9):
        t = -1 + i / 4
        bend = (1 - t * t) * 6
        loc, _ = on_head(center, R, t * 11, -27 + (bend - 4 if frown else -bend), R * 0.005)
        pts.append(loc)
    parts.append(tube(mouth, pts, R * 0.028))
    if nose:
        loc, _ = on_head(center, R, 0, -15, -R * 0.02)
        parts.append(ball("#f5b998", loc, R * 0.06))
    return parts


def cute_hair(center, R, color, long=False, bun=False):
    cx, cy, cz = center
    parts = [ball(color, (cx, cy + R * 0.12, cz + R * 0.1), R * 1.06, seg=20, rings=12)]
    # fluffy bangs across the forehead
    for yaw, pitch, s in ((-36, 30, 0.95), (-14, 36, 1.0), (10, 35, 1.05), (32, 30, 0.95)):
        parts.append(decal(color, center, R, yaw, pitch, R * 0.34 * s, flat=0.45, tall=0.8, wide=1.15, out=R * 0.02))
    # side locks over the ears' top
    for side in (-1, 1):
        parts.append(decal(color, center, R, side * 70, 12, R * 0.3, flat=0.5, tall=1.1, out=R * 0.02))
    if long:
        parts.append(ball(color, (cx, cy + R * 0.45, cz - R * 0.45), R * 0.85, scale=(1.15, 0.7, 1.3)))
    if bun:
        parts.append(ball(color, (cx, cy + R * 0.35, cz + R * 0.95), R * 0.38))
    return parts


def cute_body(shirt, pants, shoes="#5a3a2a", head_z=0.8, R=0.3, right_arm_up=False):
    parts = [
        # round tummy and shorts
        ball(shirt, (0, 0, 0.4), 0.2, scale=(1, 0.88, 1.05), seg=18, rings=10),
        ball(pants, (0, 0, 0.27), 0.185, scale=(1, 0.86, 0.6), seg=18, rings=10),
        # stubby legs and round shoes
        ball(pants, (-0.085, 0, 0.16), 0.075, scale=(1, 1, 1.3)),
        ball(pants, (0.085, 0, 0.16), 0.075, scale=(1, 1, 1.3)),
        ball(shoes, (-0.09, -0.03, 0.05), 0.08, scale=(1, 1.35, 0.65), rough=0.5),
        ball(shoes, (0.09, -0.03, 0.05), 0.08, scale=(1, 1.35, 0.65), rough=0.5),
        # neck
        cyl(SKIN, (0, 0, head_z - R * 0.95), 0.07, 0.12, verts=12, smooth=True),
        # left arm hanging, a little out
        ball(shirt, (-0.215, 0, 0.45), 0.065, scale=(1, 1, 1.7), rot=(0, -22, 0)),
        ball(SKIN, (-0.265, 0, 0.32), 0.058),
    ]
    if right_arm_up:
        parts += [ball(shirt, (0.215, -0.07, 0.47), 0.065, scale=(1, 1, 1.7), rot=(-55, 22, 0)),
                  ball(SKIN, (0.26, -0.17, 0.4), 0.058)]
    else:
        parts += [ball(shirt, (0.215, 0, 0.45), 0.065, scale=(1, 1, 1.7), rot=(0, 22, 0)),
                  ball(SKIN, (0.265, 0, 0.32), 0.058)]
    return parts


def build_hero(name, chef=False):
    head = (0, 0, 0.8)
    R = 0.3
    shirt = "#ffffff" if chef else "#ff6b5a"
    parts = [
        *cute_body(shirt, "#3d6fe0", head_z=head[2], R=R, right_arm_up=True),
        ball(SKIN, head, R, seg=24, rings=16),
        *cute_face(head, R),
        *cute_hair(head, R, "#6b3a1f"),
        # magic wand with a glowing star
        cyl("#8a5ad8", (0.28, -0.3, 0.47), 0.016, 0.34, verts=8, rot=(-55, 0, 0)),
        star("#ffe14d", (0.28, -0.44, 0.57), 0.075, 0.035, 0.04, rot=(90, 0, 0), emit=1.2),
    ]
    if chef:
        parts += [
            cyl("#ffffff", (0, 0.03, 1.1), 0.2, 0.16, verts=16, smooth=True),
            ball("#ffffff", (0, 0.03, 1.24), 0.24, scale=(1, 1, 0.6), seg=18, rings=10),
            *[ball("#e0e0e0", (0, -0.18, z), 0.022, seg=8, rings=5) for z in (0.36, 0.44, 0.52)],
            ball("#e8352b", (0, -0.12, 0.58), 0.06, scale=(1.4, 0.6, 0.7)),
        ]
    else:
        parts += [
            # little yellow cape and belt
            ball("#ffd23f", (0, 0.13, 0.42), 0.2, scale=(1.05, 0.25, 1.15)),
            torus("#ffd23f", (0, 0, 0.33), 0.18, 0.025, scale=(1, 0.88, 1)),
            star("#ffd23f", (0, -0.17, 0.46), 0.05, 0.022, 0.03, rot=(90, 0, 0)),
        ]
    join(name, parts)


def build_characters():
    reset_scene()
    build_hero("hero")
    build_hero("chef-hero", chef=True)

    # octopus: a round friendly head with curly rounded tentacles
    head = (0, 0, 0.72)
    octo = [ball("#b06ae0", head, 0.42, seg=24, rings=16),
            *cute_face(head, 0.42, ears=None, nose=False),
            ball("#d9a8ff", (0.2, 0.05, 1.08), 0.07, scale=(1, 1, 0.5)),
            ball("#d9a8ff", (-0.17, 0.12, 1.1), 0.055, scale=(1, 1, 0.5)),
            ball("#d9a8ff", (0.33, 0.12, 0.92), 0.045, scale=(0.5, 1, 1))]
    for i in range(8):
        a = math.radians(i * 45 + 22)
        for k in range(5):
            d = 0.24 + k * 0.075
            z = 0.36 - k * 0.07 + (0.06 * (k - 3) if k > 3 else 0)
            octo.append(ball("#a35ad8", (d * math.cos(a), d * math.sin(a), max(z, 0.06)), 0.085 - k * 0.009, seg=12, rings=8))
    join("octopus", octo)

    def mage(name, robe, trim, orb, beard):
        head = (0, 0, 0.82)
        R = 0.26
        join(name, [
            cone(robe, (0, 0, 0.32), 0.3, 0.16, 0.64, verts=24, smooth=True),
            ball(robe, (0, 0, 0.62), 0.17, scale=(1, 0.9, 0.7), seg=18, rings=10),
            torus(trim, (0, 0, 0.04), 0.29, 0.03, seg=24),
            ball(robe, (-0.2, -0.02, 0.48), 0.06, scale=(1, 1, 1.7), rot=(0, -20, 0)),
            ball(SKIN, (-0.24, -0.02, 0.36), 0.05),
            ball(robe, (0.2, -0.06, 0.5), 0.06, scale=(1, 1, 1.7), rot=(-50, 20, 0)),
            ball(SKIN, (0.25, -0.14, 0.44), 0.05),
            ball(SKIN, head, R, seg=24, rings=16),
            *cute_face(head, R),
            *cute_hair(head, R, beard),
            # soft floppy wizard hat with a star
            cyl(robe, (0, 0.02, 1.02), 0.32, 0.05, verts=24, smooth=True),
            torus(trim, (0, 0.02, 1.06), 0.2, 0.035, seg=24),
            cone(robe, (0, 0.04, 1.28), 0.21, 0.07, 0.48, verts=20, rot=(-10, 0, 0), smooth=True),
            ball(robe, (0, 0.1, 1.5), 0.07),
            star(trim, (0, -0.15, 1.24), 0.07, 0.03, 0.03, rot=(80, 0, 0), emit=0.8),
            cyl("#9a6a3c", (0.28, -0.14, 0.55), 0.022, 1.0, verts=8, smooth=True),
            ball(orb, (0.28, -0.14, 1.08), 0.1, emit=1.5, rough=0.2),
        ])

    mage("reef-mage", "#7a4fc5", "#ffd23f", "#e08aff", "#5a3218")
    mage("wave-mage", "#2f7fd0", "#9ee2ff", "#7de8ff", "#2d2a2a")

    whale = [ball("#3f7fd0", (0, 0, 0.5), 0.5, scale=(1.4, 0.95, 0.85), seg=28, rings=16),
             ball("#cfe6ff", (0, -0.05, 0.3), 0.42, scale=(1.3, 0.85, 0.5), seg=24, rings=12),
             ball("#ff9aa8", (-0.55, -0.3, 0.5), 0.05, scale=(1, 0.4, 0.6)),
             cone("#3f7fd0", (0.75, 0, 0.6), 0.25, 0.04, 0.4, verts=4, rot=(0, -60, 0), scale=(1, 0.3, 1)),
             *eyes(-0.38, -0.36, 0.62, gap=0.13, r=0.08), *smile(-0.4, -0.42, 0.42, w=0.12),
             cyl("#bfe8ff", (-0.05, 0, 1.05), 0.04, 0.3, verts=6)]
    for a in range(0, 360, 60):
        whale.append(ball("#bfe8ff", (-0.05 + 0.12 * math.cos(math.radians(a)), 0.12 * math.sin(math.radians(a)), 1.22), 0.07))
    join("whale", whale)

    tree = [cyl("#8a5a2b", (0, 0, 0.45), 0.2, 0.9, verts=20, smooth=True),
            ball("#3f9c3b", (0, 0, 1.05), 0.45, seg=20, rings=12),
            ball("#5cbf4a", (-0.25, -0.1, 1.2), 0.25, seg=16, rings=10),
            ball("#5cbf4a", (0.28, -0.05, 1.15), 0.22, seg=16, rings=10),
            *eyes(0, -0.18, 0.6, gap=0.08, r=0.06), *smile(0, -0.2, 0.42, w=0.07, color="#3a1a0a"),
            cyl("#8a5a2b", (-0.3, 0, 0.6), 0.05, 0.4, verts=6, rot=(0, -55, 0)),
            cyl("#8a5a2b", (0.3, 0, 0.6), 0.05, 0.4, verts=6, rot=(0, 55, 0)),
            ball("#7a4a22", (-0.14, -0.04, 0.05), 0.11, scale=(1.2, 1.3, 0.5)),
            ball("#7a4a22", (0.14, -0.04, 0.05), 0.11, scale=(1.2, 1.3, 0.5))]
    join("tree", tree)

    bus = [box("#ffcc1f", (0, 0, 0.5), (1.2, 0.55, 0.6)),
           box("#ffcc1f", (0, 0, 0.84), (1.15, 0.5, 0.1)),
           box("#2d2a4a", (0, 0, 0.21), (1.22, 0.57, 0.04))]
    for x in (-0.38, -0.12, 0.14):
        bus.append(box("#9fe0ff", (x, -0.28, 0.62), (0.2, 0.02, 0.18), rough=0.2))
    for x in (-0.4, 0.4):
        bus.append(cyl("#222222", (x, 0, 0.17), 0.14, 0.6, verts=12, rot=(90, 0, 0)))
    for side in (-1, 1):
        bus.append(ball("#ffffff", (-0.6, side * 0.13, 0.62), 0.08, seg=10, rings=6))
        bus.append(ball("#1d2333", (-0.66, side * 0.13, 0.61), 0.04, seg=8, rings=5))
    bus.append(ball("#7a2f2f", (-0.61, 0, 0.42), 0.06, scale=(0.3, 1.4, 0.5)))
    join("bus", bus)

    robot = [cyl("#c9d6e6", (0, 0, 0.5), 0.27, 0.5, verts=24, smooth=True),
             ball("#c9d6e6", (0, 0, 0.75), 0.27, scale=(1, 1, 0.3), seg=24, rings=10),
             ball("#c9d6e6", (0, 0, 0.25), 0.27, scale=(1, 1, 0.3), seg=24, rings=10),
             ball("#e4ecf5", (0, 0, 1.0), 0.28, scale=(1.15, 1, 0.9), seg=24, rings=16),
             ball("#2b3550", (0, -0.2, 1.0), 0.22, scale=(1.05, 0.45, 0.7), seg=20, rings=12, rough=0.3),
             *eyes(0, -0.31, 1.03, gap=0.08, r=0.05, pupil="#7de8ff"),
             *smile(0, -0.31, 0.95, w=0.045, color="#7de8ff"),
             ball("#ff9aa8", (-0.2, -0.2, 0.93), 0.035, scale=(1, 0.4, 0.6)),
             ball("#ff9aa8", (0.2, -0.2, 0.93), 0.035, scale=(1, 0.4, 0.6)),
             cyl("#8892a2", (0, 0, 1.3), 0.015, 0.14, verts=8),
             ball("#ffd23f", (0, 0, 1.38), 0.05, emit=1.5),
             ball("#8892a2", (-0.32, 0, 1.0), 0.06, scale=(0.6, 1, 1)),
             ball("#8892a2", (0.32, 0, 1.0), 0.06, scale=(0.6, 1, 1)),
             ball("#4fa8ff", (0, -0.26, 0.55), 0.09, scale=(1, 0.3, 1), emit=0.5),
             ball("#a8b4c4", (-0.33, 0, 0.55), 0.06, scale=(1, 1, 2)),
             ball("#a8b4c4", (0.33, 0, 0.55), 0.06, scale=(1, 1, 2)),
             ball("#8892a2", (-0.35, 0, 0.38), 0.065),
             ball("#8892a2", (0.35, 0, 0.38), 0.065),
             ball("#8892a2", (-0.12, -0.02, 0.1), 0.09, scale=(1, 1.3, 0.8)),
             ball("#8892a2", (0.12, -0.02, 0.1), 0.09, scale=(1, 1.3, 0.8))]
    join("robot", robot)

    fish = [ball("#4fc3f7", (0, 0, 0.6), 0.36, scale=(1.4, 0.7, 0.9)),
            ball("#e1f5fe", (0, -0.05, 0.5), 0.3, scale=(1.3, 0.6, 0.6)),
            cone("#29a3e0", (0.58, 0, 0.6), 0.25, 0.0, 0.3, verts=4, rot=(0, -90, 0), scale=(1, 0.25, 1)),
            *eyes(-0.3, -0.2, 0.68, gap=0.08, r=0.06), *smile(-0.38, -0.2, 0.52, w=0.06),
            ball("#9ee2ff", (0.05, 0.3, 0.8), 0.3, scale=(0.9, 0.1, 0.45), rot=(30, 0, 0)),
            ball("#9ee2ff", (0.05, -0.3, 0.8), 0.3, scale=(0.9, 0.1, 0.45), rot=(-30, 0, 0))]
    join("fish", fish)

    # the boss: a big grumpy-but-cute purple blob
    head = (0, 0, 0.95)
    boss = [ball("#6a35a0", head, 0.78, seg=28, rings=18),
            ball("#9b6ad0", (0, -0.4, 0.42), 0.4, scale=(1.1, 0.5, 0.6), seg=20, rings=12),
            *cute_face(head, 0.78, ears=None, nose=False, frown=True, mouth="#2b1640"),
            # little angry brows
            *[decal("#2b1640", head, 0.78, side * 21, 13, 0.1, flat=0.3, tall=0.3, wide=1.4, out=0.01)
              for side in (-1, 1)],
            # tiny rounded fangs
            *[decal("#ffffff", head, 0.78, side * 6, -31, 0.03, flat=0.6, tall=1.3, out=-0.012) for side in (-1, 1)],
            cone("#ffe6a8", (-0.42, 0, 1.68), 0.14, 0.03, 0.36, verts=16, rot=(0, -25, 0), smooth=True),
            cone("#ffe6a8", (0.42, 0, 1.68), 0.14, 0.03, 0.36, verts=16, rot=(0, 25, 0), smooth=True),
            ball("#6a35a0", (-0.78, -0.1, 0.85), 0.18, scale=(1, 1, 1.5), rot=(0, -40, 0)),
            ball("#6a35a0", (0.78, -0.1, 0.85), 0.18, scale=(1, 1, 1.5), rot=(0, 40, 0)),
            ball("#4a2470", (-0.3, -0.1, 0.12), 0.24, scale=(1, 1.3, 0.6)),
            ball("#4a2470", (0.3, -0.1, 0.12), 0.24, scale=(1, 1.3, 0.6))]
    for i in range(4):
        boss.append(cone("#ff7ad9", (0, 0.6 + 0.05 * math.sin(i), 0.7 + i * 0.28), 0.1, 0.02, 0.22, verts=12, rot=(-70, 0, 0), smooth=True))
    join("boss-monster", boss)

    export(OUT / "characters.glb")


# ---------------------------------------------------------------- rooms & furniture
# One floor cell is 1 x 1.09 units; models stand on z=0 and face -Y (the camera).


def build_furniture():
    reset_scene()
    W = WOOD
    join("bed", [
        box("#8a5a35", (0, 0.05, 0.15), (0.8, 0.95, 0.3)),
        box("#ffffff", (0, 0.05, 0.33), (0.74, 0.9, 0.08)),
        box("#5aa0e8", (0, -0.12, 0.38), (0.76, 0.6, 0.06)),
        box("#ffffff", (0, 0.33, 0.42), (0.5, 0.2, 0.1)),
        box("#8a5a35", (0, 0.5, 0.4), (0.82, 0.06, 0.8)),
    ])
    join("teddy", [
        ball("#c98b4b", (0, 0, 0.2), 0.2, scale=(1, 0.9, 1)),
        ball("#c98b4b", (0, 0, 0.5), 0.15),
        ball("#c98b4b", (-0.12, 0, 0.63), 0.06), ball("#c98b4b", (0.12, 0, 0.63), 0.06),
        ball("#f2d0a0", (0, -0.13, 0.47), 0.06),
        ball("#222222", (-0.06, -0.13, 0.54), 0.02), ball("#222222", (0.06, -0.13, 0.54), 0.02),
        ball("#e8352b", (0, -0.12, 0.36), 0.05, scale=(1.6, 0.5, 0.6)),
    ])
    join("plant", [
        cone("#c2532f", (0, 0, 0.15), 0.16, 0.22, 0.3, verts=10),
        ball("#3f9c3b", (0, 0, 0.45), 0.2, seg=8, rings=5, smooth=False),
        ball("#5cbf4a", (0.12, 0.05, 0.58), 0.14, seg=8, rings=5, smooth=False),
        ball("#5cbf4a", (-0.12, -0.03, 0.6), 0.13, seg=8, rings=5, smooth=False),
    ])
    shelf = [box(W, (0, 0.25, 0.6), (0.85, 0.35, 1.2))]
    for z in (0.25, 0.6, 0.95):
        shelf.append(box("#6e4426", (0, 0.07, z), (0.78, 0.02, 0.02)))
        for i, c in enumerate(["#e8352b", "#4fa8ff", "#ffd23f", "#5fd17a", "#c792ff"]):
            shelf.append(box(c, (-0.3 + i * 0.15, 0.12, z + 0.13), (0.08, 0.2, 0.24)))
    join("bookshelf", shelf)
    join("sofa", [
        box("#e86f5a", (0, 0, 0.18), (0.9, 0.6, 0.3)),
        box("#e86f5a", (0, 0.24, 0.45), (0.9, 0.14, 0.5)),
        box("#d8553a", (-0.42, 0, 0.35), (0.12, 0.6, 0.3)),
        box("#d8553a", (0.42, 0, 0.35), (0.12, 0.6, 0.3)),
        box("#ffd2a8", (-0.2, -0.02, 0.36), (0.32, 0.4, 0.06)),
        box("#ffd2a8", (0.2, -0.02, 0.36), (0.32, 0.4, 0.06)),
    ])
    legs = lambda c, w, d, h: [cyl(c, (x, y, h / 2), 0.03, h, verts=6) for x in (-w, w) for y in (-d, d)]
    join("chair", [box(W, (0, 0, 0.32), (0.4, 0.4, 0.06)), box(W, (0, 0.18, 0.6), (0.4, 0.05, 0.5)),
                   *legs(W, 0.17, 0.17, 0.3)])
    join("table", [cyl(W, (0, 0, 0.42), 0.36, 0.06, verts=16), cyl(W, (0, 0, 0.2), 0.05, 0.4, verts=8),
                   cyl("#ffffff", (0.1, 0, 0.5), 0.06, 0.1, verts=10), cyl("#7fd3ff", (-0.12, 0.05, 0.48), 0.05, 0.06, verts=10)])
    join("basket", [cyl("#c98b4b", (0, 0, 0.14), 0.25, 0.28, verts=12),
                    torus("#a46a3c", (0, 0, 0.3), 0.18, 0.025, rot=(90, 0, 0)),
                    ball("#e8352b", (-0.08, 0, 0.3), 0.08), ball("#ffffff", (0.1, 0.02, 0.29), 0.09, scale=(1.3, 1, 0.6))])
    join("window", [box("#ffffff", (0, 0.4, 0.75), (0.7, 0.08, 0.7)),
                    box("#7fd3ff", (0, 0.35, 0.75), (0.58, 0.04, 0.58), rough=0.15),
                    box("#ffffff", (0, 0.33, 0.75), (0.04, 0.04, 0.58)),
                    box("#ffffff", (0, 0.33, 0.75), (0.58, 0.04, 0.04)),
                    box(W, (0, 0.25, 0.38), (0.78, 0.2, 0.05))])
    join("backpack", [box("#e8352b", (0, 0, 0.22), (0.36, 0.22, 0.42)),
                      box("#c0392b", (0, -0.13, 0.17), (0.26, 0.06, 0.2)),
                      torus("#c0392b", (0, 0, 0.45), 0.09, 0.025, rot=(90, 0, 0))])
    join("tree", [cyl(W, (0, 0, 0.35), 0.1, 0.7, verts=8), ball("#3f9c3b", (0, 0, 1.0), 0.45, seg=10, rings=7, smooth=False),
                  ball("#5cbf4a", (0.2, -0.15, 1.2), 0.28, seg=8, rings=5, smooth=False)])
    join("small-tree", [cyl(W, (0, 0, 0.2), 0.06, 0.4, verts=8), cone("#3f9c3b", (0, 0, 0.62), 0.3, 0.0, 0.6, verts=8),
                        cone("#5cbf4a", (0, 0, 0.9), 0.22, 0.0, 0.42, verts=8)])
    join("flower", flower(-0.15, 0, 0, "#ffd84d", s=1.8) + flower(0.15, 0.1, 0, "#ffffff", s=1.5) + flower(0.05, -0.18, 0, "#ffd84d", s=1.3))
    join("tulip", flower(-0.12, 0, 0, "#ff6f91", s=1.8) + flower(0.16, 0.08, 0, "#c792ff", s=1.5))
    join("bush", [ball("#46ad48", (0, 0, 0.2), 0.28, scale=(1.3, 1, 0.8), seg=10, rings=6, smooth=False),
                  ball("#5cbf4a", (0.2, -0.05, 0.3), 0.18, seg=8, rings=5, smooth=False)])
    join("balloon", [cyl("#ffffff", (0, 0, 0.45), 0.006, 0.9, verts=4), ball("#ff5a7a", (0, 0, 1.05), 0.2, scale=(1, 1, 1.2)),
                     ball("#4fa8ff", (0.2, 0.05, 0.95), 0.16, scale=(1, 1, 1.2)), box(W, (0, 0, 0.05), (0.2, 0.2, 0.1))])
    join("clock", [box("#8a5a35", (0, 0.1, 0.7), (0.5, 0.35, 1.4)), cyl("#fff8e8", (0, -0.08, 1.15), 0.18, 0.02, verts=20, rot=(90, 0, 0)),
                   box("#222222", (0, -0.1, 1.2), (0.02, 0.01, 0.12)), box("#222222", (0.04, -0.1, 1.15), (0.09, 0.01, 0.02)),
                   ball("#ffd23f", (0, -0.08, 0.55), 0.08, scale=(1, 0.3, 1)), cyl("#ffd23f", (0, -0.08, 0.75), 0.01, 0.3, verts=4)])
    join("counter", [box("#8a5a35", (0, 0, 0.35), (0.95, 0.5, 0.7)), box("#e8c39b", (0, 0, 0.72), (1.0, 0.55, 0.05)),
                     cone("#ffd23f", (0.25, 0, 0.82), 0.08, 0.02, 0.12, verts=10), ball("#ffd23f", (0.25, 0, 0.89), 0.02)])
    join("mapboard", [box(W, (0, 0.1, 0.6), (0.8, 0.06, 0.6)), box("#f6e3b0", (0, 0.06, 0.6), (0.72, 0.03, 0.52)),
                      ball("#7cc957", (-0.15, 0.04, 0.65), 0.08, scale=(1, 0.2, 0.7)), ball("#7cc957", (0.15, 0.04, 0.52), 0.06, scale=(1, 0.2, 0.7)),
                      ball("#e8352b", (0.2, 0.04, 0.72), 0.03), cyl(W, (-0.3, 0.12, 0.2), 0.03, 0.4, verts=6), cyl(W, (0.3, 0.12, 0.2), 0.03, 0.4, verts=6)])
    join("luggage", [box("#4fa8ff", (-0.15, 0, 0.25), (0.3, 0.2, 0.5)), box("#e8352b", (0.18, 0, 0.18), (0.3, 0.22, 0.36)),
                     box("#2d2a4a", (-0.15, 0, 0.53), (0.12, 0.04, 0.06)), box("#2d2a4a", (0.18, 0, 0.39), (0.12, 0.04, 0.06))])
    join("door", [box("#7a4a22", (0, 0.35, 0.55), (0.62, 0.08, 1.1)), ball("#ffd23f", (0.2, 0.3, 0.55), 0.04),
                  box("#d9b45a", (0, 0, 0.01), (0.7, 0.6, 0.02))])
    join("shopfront", [box("#fff2d6", (0, 0.3, 0.6), (0.95, 0.3, 1.2)), box("#7a4a22", (0, 0.14, 0.42), (0.4, 0.04, 0.84)),
                       *[box("#e8352b" if i % 2 == 0 else "#ffffff", (-0.4 + i * 0.16, 0.05, 1.05), (0.16, 0.4, 0.04), rot=(-20, 0, 0)) for i in range(6)]])
    join("wallwood", [box("#8a5a35", (0, 0.3, 0.55), (1.0, 0.25, 1.1)), *[box("#6e4426", (0, 0.17, 0.15 + i * 0.27), (1.0, 0.02, 0.03)) for i in range(4)]])
    join("minedoor", [box("#6e4426", (0, 0.3, 0.6), (1.0, 0.25, 1.2)), box("#2a1e1a", (0, 0.17, 0.42), (0.55, 0.02, 0.84)),
                      box(W, (-0.3, 0.15, 0.45), (0.08, 0.08, 0.9)), box(W, (0.3, 0.15, 0.45), (0.08, 0.08, 0.9)),
                      box(W, (0, 0.15, 0.9), (0.7, 0.08, 0.08))])
    join("rock", [ball("#8a8a8a", (0, 0, 0.25), 0.35, scale=(1.2, 1, 0.9), seg=7, rings=5, smooth=False),
                  ball("#9e9e9e", (0.25, -0.1, 0.18), 0.2, seg=6, rings=4, smooth=False)])
    join("ore", [ball("#7d6f68", (0, 0, 0.28), 0.36, scale=(1.15, 1, 0.95), seg=7, rings=5, smooth=False),
                 *[ball("#ffd23f", p, 0.07, seg=6, rings=4, smooth=False, emit=0.6) for p in [(-0.15, -0.3, 0.35), (0.12, -0.28, 0.45), (0.2, -0.22, 0.2), (-0.05, -0.2, 0.58)]]])
    join("lamp", [cyl("#2d2a4a", (0, 0, 0.45), 0.025, 0.9, verts=6), box("#2d2a4a", (0, 0, 0.95), (0.2, 0.2, 0.25)),
                  ball("#ffcf5a", (0, 0, 0.95), 0.09, emit=3.0)])
    rails = []
    for i in range(4):
        rails.append(box(W, (0, -0.4 + i * 0.27, 0.02), (0.8, 0.1, 0.04)))
    rails += [box("#9a9a9a", (x, 0, 0.06), (0.04, 1.08, 0.04)) for x in (-0.25, 0.25)]
    join("rails", rails)
    join("support", [box(W, (-0.35, 0, 0.6), (0.1, 0.1, 1.2)), box(W, (0.35, 0, 0.6), (0.1, 0.1, 1.2)), box(W, (0, 0, 1.15), (0.85, 0.12, 0.1))])
    join("hive", [*[torus("#f2b51c", (0, 0, z), r, 0.08) for r, z in [(0.2, 0.15), (0.24, 0.3), (0.2, 0.45), (0.13, 0.57)]],
                  ball("#f2b51c", (0, 0, 0.35), 0.2, scale=(1, 1, 1.4)), ball("#5a3a1a", (0, -0.2, 0.25), 0.05),
                  cyl(W, (0, 0, 0.03), 0.3, 0.06, verts=10)])
    join("oven", [box("#b9c4cf", (0, 0.05, 0.4), (0.8, 0.6, 0.8)), box("#2d2a4a", (0, -0.26, 0.35), (0.5, 0.02, 0.35)),
                  box("#ff9b3d", (0, -0.27, 0.32), (0.4, 0.02, 0.2), emit=1.2), cyl("#9a9a9a", (0.25, 0.2, 0.95), 0.07, 0.3, verts=8)])
    join("worktable", [box(W, (0, 0, 0.55), (0.9, 0.6, 0.08)), *legs(W, 0.38, 0.24, 0.52),
                       ball("#f6e3c0", (0, 0, 0.66), 0.17, scale=(1.3, 1, 0.5))])
    join("pedestal", [cyl("#e8c39b", (0, 0, 0.1), 0.3, 0.2, verts=14), cyl("#c98b4b", (0, 0, 0.21), 0.32, 0.03, verts=14)])

    # A villager; the game recolours shirt / hair per character.
    join("villager", [
        *cute_body("#5fd17a", "#4a5a8a", head_z=0.8, R=0.3),
        ball(SKIN, (0, 0, 0.8), 0.3, seg=24, rings=16),
        *cute_face((0, 0, 0.8), 0.3),
        *cute_hair((0, 0, 0.8), 0.3, "#3a2a1a"),
    ])
    export(OUT / "furniture.glb")


# ---------------------------------------------------------------- flag island games


def build_games():
    reset_scene()
    leaf = lambda c, a, z=0.06, r=0.09: ball(c, (0.09 * math.cos(math.radians(a)), 0.09 * math.sin(math.radians(a)), z), r,
                                         scale=(1, 1, 0.3), seg=10, rings=5)
    join("clover4", [cyl("#3f9c3b", (0, 0, 0.1), 0.015, 0.2, verts=5), *[leaf("#3cc867", a, 0.2) for a in (0, 90, 180, 270)],
                     ball("#ffe36e", (0, 0, 0.23), 0.03)])
    join("clover3", [cyl("#3f9c3b", (0, 0, 0.08), 0.015, 0.16, verts=5), *[leaf("#7cc957", a, 0.16, 0.08) for a in (90, 210, 330)]])
    join("candy", [ball("#ff6fb0", (0, 0, 0), 0.4, scale=(1, 1, 1)),
                   torus("#ffffff", (0, 0, 0), 0.4, 0.06, rot=(90, 0, 0)),
                   torus("#ffffff", (0, 0, 0), 0.4, 0.06, rot=(90, 0, 60)),
                   cone("#ff9ccc", (-0.55, 0, 0), 0.22, 0.02, 0.3, verts=8, rot=(0, 90, 0)),
                   cone("#ff9ccc", (0.55, 0, 0), 0.22, 0.02, 0.3, verts=8, rot=(0, -90, 0))])
    join("apple", [ball("#e8352b", (0, 0, 0.12), 0.12, scale=(1, 1, 0.9)), cyl(WOOD, (0, 0, 0.25), 0.012, 0.06, verts=5),
                   ball("#3cc867", (0.04, 0, 0.26), 0.035, scale=(1.4, 0.6, 0.4))])
    join("warning", [cyl("#ffd23f", (0, 0, 0.02), 0.42, 0.04, verts=3, rot=(0, 0, 90)),
                     box("#2d2a4a", (0, 0, 0.05), (0.05, 0.22, 0.02)), box("#2d2a4a", (0, -0.17, 0.05), (0.05, 0.05, 0.02))])
    join("well", [cyl("#9a9a9a", (0, 0, 0.2), 0.32, 0.4, verts=12), cyl("#4fb8f0", (0, 0, 0.38), 0.26, 0.03, verts=12, rough=0.2),
                  box(WOOD, (-0.3, 0, 0.6), (0.06, 0.06, 0.6)), box(WOOD, (0.3, 0, 0.6), (0.06, 0.06, 0.6)),
                  wedge("#c2532f", (0, 0, 0.88), (0.75, 0.55, 0.22)), cyl("#9a9a9a", (0.12, -0.2, 0.5), 0.07, 0.14, verts=10)])
    join("soil", [ball("#7a4a22", (0, 0, 0.02), 0.4, scale=(1, 1, 0.22), seg=10, rings=5, smooth=False)])
    join("sprout", [ball("#7a4a22", (0, 0, 0.02), 0.4, scale=(1, 1, 0.22), seg=10, rings=5, smooth=False),
                    cyl("#3f9c3b", (0, 0, 0.15), 0.015, 0.2, verts=5),
                    ball("#5cbf4a", (-0.05, 0, 0.24), 0.05, scale=(1.4, 0.5, 0.4)), ball("#5cbf4a", (0.05, 0, 0.26), 0.05, scale=(1.4, 0.5, 0.4))])
    join("bloom", [ball("#7a4a22", (0, 0, 0.02), 0.4, scale=(1, 1, 0.22), seg=10, rings=5, smooth=False),
                   *flower(0, 0, 0.05, "#ff8fc0", s=2.0), *flower(0.18, 0.1, 0.05, "#ff6f91", s=1.5), *flower(-0.17, 0.08, 0.05, "#ffffff", s=1.4)])
    join("flame", [cone("#ff7a1a", (0, 0, 0.3), 0.3, 0.0, 0.6, verts=8, emit=1.4), cone("#ffd23f", (0, -0.05, 0.25), 0.18, 0.0, 0.4, verts=6, emit=1.8),
                   cone("#e8352b", (0.15, 0.05, 0.2), 0.12, 0.0, 0.35, verts=6, emit=1.2), cyl("#5a3a1a", (0, 0, 0.03), 0.35, 0.06, verts=8)])
    join("grass", [*[cone("#5cbf4a", (0.25 * math.cos(a), 0.25 * math.sin(a), 0.1), 0.06, 0.0, 0.22, verts=4) for a in [i * 0.9 for i in range(7)]],
                   *flower(0, 0, 0, "#ffd84d", s=1.2)])
    join("kite", [box("#ff5a7a", (0, 0, 0), (0.5, 0.03, 0.5), rot=(0, 45, 0)), box("#ffd23f", (0, -0.02, 0), (0.04, 0.02, 0.7), rot=(0, 0, 0)),
                  box("#ffd23f", (0, -0.02, 0), (0.7, 0.02, 0.04)),
                  *[box(c, (0.02 * i, 0, -0.45 - i * 0.12), (0.1, 0.02, 0.06), rot=(0, 30 * (-1) ** i, 0)) for i, c in enumerate(["#4fa8ff", "#5fd17a", "#ff9b3d", "#c792ff"])]])
    join("ring", [torus("#ffffff", (0, 0, 0), 0.6, 0.06, rot=(90, 0, 0), seg=24, mseg=6, emit=0.4),
                  torus("#9ee2ff", (0, 0, 0), 0.48, 0.03, rot=(90, 0, 0), seg=24, mseg=4, emit=0.6)])
    join("cloud", [ball("#ffffff", (0, 0, 0), 0.5, scale=(1.4, 1, 0.8)), ball("#ffffff", (-0.55, 0.05, -0.1), 0.35),
                   ball("#ffffff", (0.55, -0.02, -0.08), 0.38), ball("#eef8ff", (0.15, 0.1, 0.3), 0.33)])
    join("wings", [ball("#ffffff", (side * 0.32, 0.12, 0), 0.28, scale=(1.3, 0.15, 0.7), rot=(0, side * -20, side * 15)) for side in (-1, 1)])
    join("dock", [box(WOOD, (0, 0, 0.08), (0.9, 0.9, 0.08)), *[cyl("#6e4426", (x, y, 0), 0.05, 0.4, verts=6) for x in (-0.4, 0.4) for y in (-0.4, 0.4)],
                  cyl("#ececec", (0.3, 0.3, 0.5), 0.02, 0.8, verts=6), wedge("#3cc867", (0.45, 0.3, 0.75), (0.28, 0.02, 0.18), rot=(0, 90, 0))])
    for name, color in [("bar0", "#ffd23f"), ("bar1", "#4fa8ff"), ("bar2", "#a35ad8")]:
        join(name, [box(color, (0, 0, 0.35), (0.9, 0.35, 0.12)), *[cyl("#9a9a9a", (x, 0, 0.15), 0.03, 0.3, verts=6) for x in (-0.35, 0.35)],
                    ball("#ffffff", (0, -0.18, 0.36), 0.05, emit=0.3)])
    join("mallet", [cyl(WOOD, (0, 0, 0.25), 0.02, 0.5, verts=6), ball("#e8352b", (0, 0, 0.52), 0.07)])
    # butterfly: the game flaps wing_l / wing_r and recolours #5fb8ff
    def wing(side):
        return [ball("#5fb8ff", (side * 0.17, -0.02, 0.06), 0.16, scale=(1, 0.12, 0.85), rot=(0, side * -20, 0)),
                ball("#5fb8ff", (side * 0.13, -0.02, -0.1), 0.11, scale=(1, 0.12, 0.8), rot=(0, side * 25, 0)),
                ball("#ffffff", (side * 0.2, -0.04, 0.1), 0.035, scale=(1, 0.3, 1)),
                ball("#ffe36e", (side * 0.13, -0.04, -0.11), 0.03, scale=(1, 0.3, 1))]
    join("butterfly", [
        ball("#3a2a4a", (0, 0, 0), 0.035, scale=(1, 1, 4)),
        ball("#3a2a4a", (0, 0, 0.16), 0.045),
        *eyes(0, -0.04, 0.165, gap=0.02, r=0.013),
        cyl("#3a2a4a", (-0.03, 0, 0.24), 0.005, 0.12, verts=5, rot=(0, -25, 0)),
        cyl("#3a2a4a", (0.03, 0, 0.24), 0.005, 0.12, verts=5, rot=(0, 25, 0)),
        ball("#ffd23f", (-0.055, 0, 0.3), 0.015), ball("#ffd23f", (0.055, 0, 0.3), 0.015),
    ], children=[("wing_l", wing(-1), (0, 0, 0)), ("wing_r", wing(1), (0, 0, 0))])

    # camping: tent, campfire logs and a sleeping bag
    join("tent", [
        wedge("#ff8a3d", (0, 0, 0), (1.5, 1.4, 1.0), rot=(0, 0, 90)),
        wedge("#7a3a1a", (0, -0.75, 0), (0.04, 0.62, 0.62), rot=(0, 0, 90)),
        cyl("#7a4a22", (0, -0.78, 0.55), 0.02, 1.1, verts=6),
        ball("#ffd23f", (0, -0.78, 1.1), 0.05),
        *[cyl("#d9d9d9", (sx * 0.85, -0.85, 0.02), 0.015, 0.1, verts=5) for sx in (-1, 1)],
    ])
    logs = [cyl("#8a5a2b", (0, 0, 0.08), 0.06, 0.6, verts=10, rot=(90, 0, a), smooth=True) for a in (0, 60, 120)]
    stones = [ball("#9aa3ad", (0.38 * math.cos(math.radians(a)), 0.38 * math.sin(math.radians(a)), 0.05), 0.08, scale=(1, 1, 0.7))
              for a in range(0, 360, 36)]
    join("campfire", [*logs, *stones])
    join("sleepingbag", [
        ball("#4fa8ff", (0, 0, 0.1), 0.5, scale=(0.5, 1.1, 0.22), seg=18, rings=10),
        ball("#ffd23f", (0, 0.42, 0.12), 0.22, scale=(1, 0.5, 0.4)),
        torus("#2c6fc0", (0, 0, 0.11), 0.22, 0.03, scale=(1.05, 0.1, 1), rot=(90, 0, 0)),
    ])
    # under the sea: coral (game recolours #ff8a80), seaweed and a friendly turtle
    coral = [cyl("#ff8a80", (0, 0, 0.25), 0.09, 0.5, verts=10, smooth=True)]
    for a, lean, h in ((0, 30, 0.55), (120, 35, 0.45), (240, 28, 0.5), (60, 15, 0.7), (180, 18, 0.62), (300, 22, 0.58)):
        dx, dy = math.cos(math.radians(a)), math.sin(math.radians(a))
        top = (dx * h * math.sin(math.radians(lean)), dy * h * math.sin(math.radians(lean)), 0.3 + h * math.cos(math.radians(lean)))
        coral.append(cyl("#ff8a80", tuple(t / 2 + (0, 0, 0.15)[i] for i, t in enumerate(top)), 0.06, h, verts=8,
                         rot=(-dy * lean, dx * lean, 0), smooth=True))
        coral.append(ball("#ff8a80", top, 0.09))
    join("coral", coral)
    join("seaweed", [ball("#3cb371", (0.04 * math.sin(i), 0, 0.12 + i * 0.2), 0.08, scale=(1, 0.5, 1.6)) for i in range(6)])
    join("turtle", [
        ball("#5fbf6a", (0, 0, 0.18), 0.3, scale=(1, 1.2, 0.5), seg=20, rings=12),
        ball("#a8e07a", (0, 0, 0.12), 0.32, scale=(1, 1.22, 0.25)),
        ball("#a8e07a", (0, -0.42, 0.2), 0.13, seg=16, rings=10),
        *eyes(0, -0.52, 0.24, gap=0.06, r=0.035), *smile(0, -0.54, 0.18, w=0.035),
        *[ball("#a8e07a", (sx * 0.28, sy * 0.22, 0.1), 0.08, scale=(1.4, 0.7, 0.4)) for sx in (-1, 1) for sy in (-1, 1)],
    ])

    # race car (front is -Y) with an open cockpit for the hero, and a traffic cone
    join("racecar", [
        ball("#e8352b", (0, 0, 0.32), 0.5, scale=(0.75, 1.6, 0.42), seg=24, rings=12),
        ball("#e8352b", (0, -0.62, 0.26), 0.28, scale=(1, 1.2, 0.55)),
        ball("#2b2140", (0, 0.1, 0.42), 0.24, scale=(1, 1.3, 0.6)),
        box("#ffffff", (0, -0.5, 0.48), (0.12, 0.5, 0.02)),
        box("#e8352b", (0, 0.8, 0.62), (0.8, 0.18, 0.04)),
        *[box("#2b2140", (x, 0.76, 0.5), (0.04, 0.06, 0.22)) for x in (-0.3, 0.3)],
        *[cyl("#2b2140", (x * 0.42, y, 0.2), 0.2, 0.16, verts=18, rot=(0, 90, 0), smooth=True) for x in (-1, 1) for y in (-0.5, 0.5)],
        *[cyl("#d9d9d9", (x * 0.5, y, 0.2), 0.08, 0.02, verts=12, rot=(0, 90, 0)) for x in (-1, 1) for y in (-0.5, 0.5)],
        *[ball("#ffe36e", (x, -0.92, 0.3), 0.06, emit=1.0) for x in (-0.18, 0.18)],
        star("#ffd23f", (0, -0.1, 0.56), 0.1, 0.045, 0.03, rot=(0, 0, 0)),
    ])
    join("cone", [
        cone("#ff7a1a", (0, 0, 0.35), 0.22, 0.04, 0.7, verts=20, smooth=True),
        cyl("#ffffff", (0, 0, 0.38), 0.135, 0.1, verts=20, smooth=True),
        box("#ff7a1a", (0, 0, 0.02), (0.55, 0.55, 0.04)),
    ])

    # treasure chest with a rounded lid, gold bands and a lock
    join("chest", [
        box("#a8642e", (0, 0, 0.16), (0.56, 0.4, 0.3)),
        cyl("#b8733a", (0, 0, 0.31), 0.2, 0.56, verts=20, rot=(0, 90, 0), scale=(1, 1, 0.75), smooth=True),
        *[box("#ffd23f", (x, 0, 0.17), (0.06, 0.42, 0.32), rough=0.35) for x in (-0.2, 0.2)],
        *[cyl("#ffd23f", (x, 0, 0.31), 0.21, 0.06, verts=20, rot=(0, 90, 0), scale=(1, 1, 0.75), rough=0.35, smooth=True) for x in (-0.2, 0.2)],
        box("#ffd23f", (0, -0.21, 0.27), (0.1, 0.03, 0.12), rough=0.35),
        ball("#5a3a1a", (0, -0.225, 0.26), 0.02),
    ])
    export(OUT / "games.glb")


if __name__ == "__main__":
    build_world()
    build_characters()
    build_furniture()
    build_games()
