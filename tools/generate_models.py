"""Create original, low-poly GLB assets. Run with: pip install numpy trimesh
Not required to run the game: all generated models are already bundled.
"""
from pathlib import Path
import numpy as np
import trimesh

ROOT = Path(__file__).resolve().parents[1] / 'assets' / 'models'
ROOT.mkdir(parents=True, exist_ok=True)


def pbr(mesh, rgb, metallic=0.06, roughness=0.6):
    material = trimesh.visual.material.PBRMaterial(
        baseColorFactor=[int(k) for k in rgb] + [255],
        metallicFactor=float(metallic), roughnessFactor=float(roughness),
        doubleSided=True)
    mesh.visual = trimesh.visual.TextureVisuals(material=material)
    return mesh


def ellipsoid(scale, loc, color, subdivisions=2, metallic=.06, roughness=.55):
    mesh = trimesh.creation.icosphere(subdivisions=subdivisions, radius=1)
    mesh.apply_scale(scale)
    mesh.apply_translation(loc)
    return pbr(mesh, color, metallic, roughness)


def box(extents, loc, color, metallic=.05):
    mesh = trimesh.creation.box(extents=extents)
    mesh.apply_translation(loc)
    return pbr(mesh, color, metallic)


def extruded_polygon(xz, height, color, metallic=.12):
    n=len(xz)
    vertices=np.array([[x,+height/2,z] for x,z in xz]+[[x,-height/2,z] for x,z in xz],dtype=float)
    faces=[]
    for i in range(1,n-1):
        faces.append([0,i+1,i]); faces.append([n,n+i,n+i+1])
    for i in range(n):
        j=(i+1)%n
        faces.append([i,j,n+j]); faces.append([i,n+j,n+i])
    mesh=trimesh.Trimesh(vertices=vertices,faces=faces,process=True)
    mesh.fix_normals()
    return pbr(mesh,color,metallic)


def cylinder_between(a,b,radius,color,sections=12,metallic=.08):
    a=np.asarray(a,dtype=float);b=np.asarray(b,dtype=float)
    direction=b-a
    mesh=trimesh.creation.cylinder(radius=radius,height=np.linalg.norm(direction),sections=sections)
    transform=trimesh.geometry.align_vectors([0,0,1],direction)
    if transform is not None: mesh.apply_transform(transform)
    mesh.apply_translation((a+b)/2)
    return pbr(mesh,color,metallic)


def create_ship():
    parts=[]
    # The bow faces -Z, exactly like the stage-1 ship.
    hull=ellipsoid([.53,.36,1.75],[0,0,-.02],[208,227,241],subdivisions=3,metallic=.3)
    parts.append(hull)
    # Forward nose armor, with central ridge.
    parts.append(extruded_polygon([(-.27,-.96),(0,-2.02),(.27,-.96),(.15,-.35),(-.15,-.35)],.12,[47,161,216],.23))
    parts.append(ellipsoid([.35,.23,.72],[0,.32,-.48],[17,68,121],3,.25,.14))
    # Angular main wings.
    left=[(-.32,-.6),(-.95,-.36),(-2.35,.57),(-2.35,.92),(-.73,.78),(-.29,1.03)]
    right=[(-x,z) for x,z in left[::-1]]
    parts.append(extruded_polygon(left,.16,[115,141,181],.23))
    parts.append(extruded_polygon(right,.16,[115,141,181],.23))
    # High contrast blue wing panels.
    parts.append(extruded_polygon([(-.87,.07),(-2.12,.63),(-2.12,.72),(-.73,.47)],.035,[52,193,239],.14))
    parts.append(extruded_polygon([(.87,.07),(2.12,.63),(2.12,.72),(.73,.47)],.035,[52,193,239],.14))
    # Raked vertical fins.
    for sx in [-1,1]:
        parts.append(box([.13,.47,.62],[sx*.57,.23,.83],[58,132,190],.22))
        parts.append(ellipsoid([.26,.22,.68],[sx*.34,-.12,1.00],[54,73,107],2,.32,.58))
        parts.append(cylinder_between([sx*.36,-.12,.96],[sx*.36,-.12,1.35],.155,[31,46,76],12,.28))
        parts.append(cylinder_between([sx*.36,-.12,1.29],[sx*.36,-.12,1.42],.145,[42,203,255],12,.07))
    parts.append(box([.20,.11,.50],[0,.28,.86],[67,192,230],.1))
    scene=trimesh.Scene()
    for n,part in enumerate(parts): scene.add_geometry(part,node_name=f'ship-part-{n:02d}')
    path=ROOT/'ship.glb'; path.write_bytes(scene.export(file_type='glb'))
    return path


def create_asteroids():
    outputs=[]
    color_sets=[[124,136,153],[102,113,135],[142,111,117],[102,125,130]]
    for idx in range(4):
        rng=np.random.default_rng(8302+idx)
        mesh=trimesh.creation.icosphere(subdivisions=1 if idx<3 else 2,radius=1)
        vertices=np.asarray(mesh.vertices)
        uv=vertices/np.linalg.norm(vertices,axis=1)[:,None]
        shape=np.array([1.05 + idx*.07, .8+(.11 if idx==1 else .05), .85+idx*.04])
        distort=(1+rng.uniform(-.22,.22,size=len(vertices)))
        for pit in [np.array([.3,-.2,.93]),np.array([-.8,.55,-.05])]:
            pit=pit/np.linalg.norm(pit)
            cos=uv@pit
            distort -= .10*np.exp(-((cos-1)/.22)**2)
        mesh.vertices=vertices*distort[:,None]*shape
        mesh.fix_normals()
        pbr(mesh,color_sets[idx],.02,.95)
        target=ROOT/f'asteroid-{idx+1}.glb'
        target.write_bytes(mesh.export(file_type='glb'))
        outputs.append(target)
    return outputs

if __name__=='__main__':
    paths=[create_ship(),*create_asteroids()]
    print('\n'.join(f'{p.name}: {p.stat().st_size:,} bytes' for p in paths))
