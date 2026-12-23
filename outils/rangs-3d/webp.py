# png -> webp avec transparence : blender -b -P webp.py -- QUALITE entree.png sortie.webp ...
import bpy, sys
a=sys.argv[sys.argv.index("--")+1:]; s=bpy.context.scene; s.view_settings.view_transform="Raw"; r=s.render.image_settings; r.file_format="WEBP"; r.color_mode="RGBA"; r.quality=int(a[0])
for e,o in zip(a[1::2],a[2::2]):
    i=bpy.data.images.load(e); i.colorspace_settings.name="Non-Color"; i.save_render(o,scene=s)
