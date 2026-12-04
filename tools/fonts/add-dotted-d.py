#!/usr/bin/env python3
# Adds ḍ (U+1E0D) and Ḍ (U+1E0C), used by Sicilian, to the interface fonts: the font's own d / D with its own dot below.
#   python3 tools/fonts/add-dotted-d.py assets/ui/fonts assets/ui/fonts     (needs fontTools and brotli)
# Mr Dafoe and Racing Sans One have OFL Reserved Font Names, so the modified files are renamed inside (the CSS family names are only aliases).
import sys,glob,os
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.pens.boundsPen import BoundsPen
src,out=sys.argv[1],sys.argv[2]; os.makedirs(out,exist_ok=True)
for f in sorted(glob.glob(src+'/*.woff2')):
    t=TTFont(f); cmap=t.getBestCmap(); gs=t.getGlyphSet(); glyf=t['glyf']; hm=t['hmtx']
    if 0x1e0d in cmap and 0x1e0c in cmap: print(os.path.basename(f), 'already has them'); continue
    def bb(n):
        p=BoundsPen(gs); gs[n].draw(p); return p.bounds
    dot = cmap.get(0x323) or cmap.get(0x2d9) or cmap[ord('.')]
    x0,y0,x1,y1=bb(dot); upm=t['head'].unitsPerEm
    # dot size = the font's own i-dot / full stop
    for cp,base,name in ((0x1e0d,'d','uni1E0D'),(0x1e0c,'D','uni1E0C')):
        b=cmap[ord(base)]; bx0,by0,bx1,by1=bb(b)
        gap=round(upm*0.06)
        top=by0-gap
        shift=0
        if base=='d':   # lower case: under the bowl, not the middle of the letter with its stem
            shift={'barlow-400':-35,'barlow-600':-50,'barlow-condensed-600':-40,'barlow-condensed-700':-45,'mr-dafoe':-200}.get(os.path.basename(f)[:-6],0)
        dx=round((bx0+bx1)/2-(x0+x1)/2)+shift; dy=round(top-y1)
        g=Glyph(); g.numberOfContours=-1; g.components=[]
        for n,(ox,oy),fl in ((b,(0,0),0x200),(dot,(dx,dy),0)):
            c=GlyphComponent(); c.glyphName=n; c.x,c.y=ox,oy; c.flags=0x2|0x4|fl; g.components.append(c)
        glyf[name]=g
        if name not in t.getGlyphOrder(): t.setGlyphOrder(t.getGlyphOrder()+[name])
        glyf.glyphOrder=t.getGlyphOrder()
        g.recalcBounds(glyf); hm[name]=(hm[b][0],g.xMin)
        for tab in t['cmap'].tables:
            if tab.isUnicode(): tab.cmap[cp]=name
        print(os.path.basename(f), name, 'dot glyph', dot, 'size', x1-x0, y1-y0, 'bottom', g.yMin, 'winDescent', t['OS/2'].usWinDescent)
    t['maxp'].numGlyphs=len(t.getGlyphOrder())
    new={'mr-dafoe':'Palermo Drive Script','racing-sans-one':'Palermo Drive Speed'}.get(os.path.basename(f)[:-6])
    if new:
        for r in t['name'].names:
            if r.nameID in (1,4,16): r.string=new
            elif r.nameID==3: r.string=new+': modified for Palermo Drive'
            elif r.nameID==6: r.string=new.replace(' ','')
    t.flavor='woff2'; t.save(out+'/'+os.path.basename(f))
