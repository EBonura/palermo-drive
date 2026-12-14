"""Bake the Cassaro study from the four central world tiles. Run from repo root with numpy + Pillow."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path('assets/textures/detail')
rng = np.random.default_rng(90503)


def save(name, *channels):
    pixels = np.stack(channels, axis=-1)
    Image.fromarray(np.clip(np.rint(pixels * 255), 0, 255).astype('uint8')).save(OUT / (name + '.png'), optimize=True)


def sky():
    # One metre per pixel. Leave a guard band for sampling neighbour buildings.
    roofs = Image.new('L', (512, 512))
    draw = ImageDraw.Draw(roofs)
    ground = np.zeros((512, 512))
    z, x = np.mgrid[-256:256, -256:256] + .5
    for i in [-1, 0]:
        for j in [-1, 0]:
            tile = json.loads(Path(f'world/tiles/{i}_{j}.json').read_text())
            g = tile['near']
            h = np.array(g['h']).reshape(g['nz'], g['nx'])
            u, v = (x-g['x0'])/g['s'], (z-g['z0'])/g['s']
            inside = (u >= 0) & (v >= 0) & (u < g['nx']-1) & (v < g['nz']-1)
            a, b = u[inside].astype(int), v[inside].astype(int)
            fx, fy = u[inside]-a, v[inside]-b
            ground[inside] = ((1-fx)*h[b,a]+fx*h[b,a+1])*(1-fy) + ((1-fx)*h[b+1,a]+fx*h[b+1,a+1])*fy
            for house in tile['buildings']:
                draw.polygon([v+256 for v in house['p']], fill=int(min(255, house['h']*5)))
                for hole in house.get('holes', []):
                    draw.polygon([v+256 for v in hole], fill=0)
    h = np.array(roofs, dtype='float32') / 5
    # Cosine-weighted visible sky, using the highest roof angle in each sector.
    visibility = np.zeros_like(h)
    for angle in np.arange(32) * np.pi/16:
        slope = np.zeros_like(h)
        for r in [1,2,3,4,5,6,8,10,13,16,20,25,32,40]:
            sample = np.roll(h, (round(r*np.sin(angle)), round(r*np.cos(angle))), (0,1))
            slope = np.maximum(slope, (sample-1.5)/r)
        visibility += 1/(1+slope*slope)/32
    def blur(data, radius):
        return np.array(Image.fromarray((data*255).astype('uint8')).filter(ImageFilter.GaussianBlur(radius)))/255
    # Encode local grade, horizon and open sky, independently of sun direction.
    save('cassaro-sky', blur(visibility, 1.1), ground/40, h/51)


def relief():
    n = 256
    def noise(scale):
        # Wrapped, smooth noise with no seams across texture boundaries.
        a = rng.standard_normal((scale, scale))
        y,x = np.mgrid[:n,:n]*scale/n
        i,j = x.astype(int), y.astype(int)
        u,v = x-i,y-j
        u,v = u*u*(3-2*u), v*v*(3-2*v)
        return sum(a[(j+b)%scale,(i+c)%scale]*(v if b else 1-v)*(u if c else 1-u)
                   for b in (0,1) for c in (0,1))
    grain = noise(256)
    mottling = noise(4)*.38 + noise(13)*.28 + noise(43)*.22 + grain*.22
    y,x = np.mgrid[:n,:n]+.5
    row = (y//32).astype(int)
    u = (x + np.array([0,31,10,43,2,23,52,31])[row]) % 64
    joint = np.minimum(np.minimum(u,64-u), np.minimum(y%32,32-y%32))
    d = joint + .55*noise(78)+.3*grain
    edge = np.clip((3.1-d)/3,0,1)
    hue = rng.uniform(-1,1,(8,4))[row,((x-u+32)//64).astype(int)%4]
    def material(name, height, tone):
        normal = [(np.roll(height,1,i)-np.roll(height,-1,i))*.5 for i in (1,0)]
        save(name, .5+normal[0], .5+normal[1], tone)
    material('cassaro-basole', -.53*edge + .12*mottling + .13*hue,
             .51 + .095*hue + .082*mottling - .28*edge**2 + .045*grain)
    pits = np.maximum(0, -grain-1.15)
    material('cassaro-grain', .11*mottling - .16*pits, .51+.104*mottling-.105*pits+.028*grain)


if __name__ == '__main__':
    sky()
    relief()
