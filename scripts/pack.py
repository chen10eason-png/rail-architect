import json,gzip,base64,math,os
from shapely.geometry import shape,LineString
from shapely.ops import unary_union,linemerge
from PIL import Image
from collections import defaultdict
def load(p):return json.load(open('/tmp/'+p))
def save(name,data):
 b=base64.b64encode(gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)).decode()
 print(name,len(b))
 open('src/packs/tw/'+name+'.txt','w').write(b)
def coords(points):return [[round(x,5),round(y,5)] for x,y in points]
d=load('layers.json');towns=[];county=defaultdict(list)
for f in load('town')['features']:
 p=f['properties'];c=p['COUNTYNAME'].replace('桃園縣','桃園市');g=shape(f['geometry']).buffer(0);county[c].append(g)
 def rings(g,tol):
  return [coords(a.simplify(tol).exterior.coords) for a in (g.geoms if hasattr(g,'geoms') else [g]) if a.area>.000002]
 towns.append([c,p['TOWNNAME'],coords([g.representative_point().coords[0]])[0],rings(g,.001)])
save('boundary',dict(towns=towns,counties=[[c,rings(unary_union(g),.00065)] for c,g in county.items()]))
for k in ['road','river','rail']:
 lines=linemerge([a[1] for a in d[k]])
 save(k,[coords(a.simplify(.00012 if k=='rail' else .0006).coords) for a in lines.geoms if a.length>(.0001 if k=='rail' else .0004)])
save('places',dict(lake=[coords(a) for _,a in d['lake']],use=[[k,coords(a)] for k,a in d['use']],poi=d['poi']))
tiles={(i,j):Image.open('/tmp/%d_%d.png'%(i,j)).convert('RGB') for i in range(212,215) for j in range(108,113)}
def height(lon,lat):
 x=int((lon+180)/360*65536);y=int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*32768)
 r,g,b=tiles[x//256,y//256].getpixel((x%256,y%256));return max(0,round((r*256+g-32768)/25))
save('relief',[[height(119+col*.01,25.5-row*.01) for col in range(310)] for row in range(370)])
