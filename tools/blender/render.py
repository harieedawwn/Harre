"""Blender side of the contact sheets: blender -b -P render.py -- scene.npz out.png W H
Toon-lit like the runtime: matte colour, soft two-step ramp, coloured shadow, gentle rim."""
import bpy, sys, json
import numpy as np
npz, out, W, H = sys.argv[sys.argv.index('--') + 1:][:4]
Z = np.load(npz, allow_pickle=False); meta = json.loads(str(Z['meta'])); sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sock = lambda n, *a: next(n.inputs[k] for k in a if k in n.inputs)


def material(name, image=None, plain=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; N.clear(); out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission')
    if plain: col = N.new('ShaderNodeRGB'); col.outputs[0].default_value = plain; base = col.outputs[0]
    else:
        tx = N.new('ShaderNodeTexImage'); tx.image = image; tint = N.new('ShaderNodeVertexColor'); tint.layer_name = 'tint'; mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
        sock(mul, 'Factor').default_value = 1; a, b = [i for i in mul.inputs if i.type == 'RGBA']; L.new(tx.outputs[0], a); L.new(tint.outputs[0], b); base = [o for o in mul.outputs if o.type == 'RGBA'][0]
    if meta.get('soft') and not plain:
        b = N.new('ShaderNodeBsdfPrincipled'); L.new(base, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .48; sock(b, 'Specular IOR Level', 'Specular').default_value = .35; L.new(b.outputs[0], out.inputs[0]); return m
    df = N.new('ShaderNodeBsdfDiffuse'); s2 = N.new('ShaderNodeShaderToRGB'); L.new(df.outputs[0], s2.inputs[0]); ramp = N.new('ShaderNodeValToRGB'); e = ramp.color_ramp; e.elements[0].position = .16; e.elements[0].color = (.60, .52, .74, 1)
    e.elements[1].position = .62; e.elements[1].color = (1, 1, 1, 1); k = e.elements.new(.30); k.color = (.76, .68, .82, 1); k = e.elements.new(.42); k.color = (.97, .94, .95, 1)
    L.new(s2.outputs[0], ramp.inputs[0]); m1 = N.new('ShaderNodeMix'); m1.data_type = 'RGBA'; m1.blend_type = 'MULTIPLY'; sock(m1, 'Factor').default_value = 1; a, b = [i for i in m1.inputs if i.type == 'RGBA']; L.new(base, a); L.new(ramp.outputs[0], b)
    res = [o for o in m1.outputs if o.type == 'RGBA'][0]
    if not plain:
        lw = N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .22; r2 = N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position = .5; r2.color_ramp.elements[0].color = (0, 0, 0, 1); r2.color_ramp.elements[1].position = .85; r2.color_ramp.elements[1].color = (.05, .047, .045, 1)
        L.new(lw.outputs['Facing'], r2.inputs[0]); ad = N.new('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; sock(ad, 'Factor').default_value = 1; a, b = [i for i in ad.inputs if i.type == 'RGBA']; L.new(res, a); L.new(r2.outputs[0], b); res = [o for o in ad.outputs if o.type == 'RGBA'][0]
    L.new(res, em.inputs[0]); L.new(em.outputs[0], out.inputs[0]); return m


imgs = {}
def image(p):
    if p not in imgs: imgs[p] = bpy.data.images.load(p)
    return imgs[p]


Y2Z = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
mats = {}
for k, it in enumerate(meta['items']):
    P = Y2Z(Z[f'P{k}']).astype('f4'); N = Y2Z(Z[f'N{k}']); UV = Z[f'U{k}'].copy(); C = Z[f'C{k}']; n = len(P); me = bpy.data.meshes.new(f'm{k}')
    me.vertices.add(n); me.vertices.foreach_set('co', P.ravel()); me.loops.add(n); me.loops.foreach_set('vertex_index', np.arange(n)); me.polygons.add(n // 3); me.polygons.foreach_set('loop_start', np.arange(0, n, 3)); me.update(calc_edges=True)
    UV[:, 1] = 1 - UV[:, 1]; me.uv_layers.new(name='uv').data.foreach_set('uv', UV.astype('f4').ravel()); ca = me.color_attributes.new('tint', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.c_[C, np.ones(n)].astype('f4').ravel())
    me.normals_split_custom_set(N.tolist())
    if it['tex'] not in mats: mats[it['tex']] = material(it['tex'], image(it['tex']))
    me.materials.append(mats[it['tex']]); sc.collection.objects.link(bpy.data.objects.new(f'm{k}', me))
g = meta['ground']; gm = bpy.data.meshes.new('ground')
fl = [(-60, -60, -.004), (60, -60, -.004), (60, 60, -.004), (-60, 60, -.004)]; gm.from_pydata(fl, [], [(0, 1, 2, 3)]); gm.materials.append(material('ground', plain=(*[((c / 255) ** 2.2) for c in g], 1))); 
if meta.get('floor', True): sc.collection.objects.link(bpy.data.objects.new('ground', gm))
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.9; sun.angle = .16; so = bpy.data.objects.new('sun', sun); so.rotation_euler = (np.radians(56), 0, np.radians(-26)); sc.collection.objects.link(so)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (*[((c / 255) ** 2.2) for c in g], 1); lp = w.node_tree.nodes.new('ShaderNodeLightPath'); mr = w.node_tree.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .34; mr.inputs['To Max'].default_value = 1; w.node_tree.links.new(lp.outputs['Is Camera Ray'], mr.inputs['Value']); w.node_tree.links.new(mr.outputs[0], bg.inputs[1])
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; c = meta['camera']; cam.lens = c['lens']; cam.sensor_width = 36; cam.clip_end = 500
from mathutils import Vector
eye = Vector((c['eye'][0], -c['eye'][2], c['eye'][1])); at = Vector((c['at'][0], -c['at'][2], c['at'][1])); co.location = eye; co.rotation_euler = (at - eye).to_track_quat('-Z', 'Y').to_euler()
if meta.get('soft'):      # studio light for judging sculpted shapes
    sun.energy = 1.9; sun.angle = .35; mr.inputs['To Min'].default_value = .62
    for rx, rz, en, col in ((62, 60, .9, (1, .93, .86)), (70, 200, 1.3, (.86, .92, 1))):
        l = bpy.data.lights.new('fill', 'SUN'); l.energy = en; l.color = col; l.angle = .6; l.use_shadow = rz > 100; o = bpy.data.objects.new('fill', l); o.rotation_euler = (np.radians(rx), 0, np.radians(rz)); sc.collection.objects.link(o)
for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: sc.render.engine = e; break
    except TypeError: pass
sc.eevee.taa_render_samples = 24
if meta.get('soft'): sc.eevee.use_raytracing = True; sc.eevee.use_fast_gi = True
sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = int(W); sc.render.resolution_y = int(H); sc.render.resolution_percentage = 100; sc.render.filepath = out; sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
