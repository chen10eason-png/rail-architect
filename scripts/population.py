import json,gzip,base64,collections,sys,urllib.request
from pathlib import Path
root=Path('src/packs/tw')
def data(name):return json.loads(gzip.decompress(base64.b64decode((root/(name+'.txt')).read_bytes())))
rows=[]
for i in range(1,5):
 url=f'https://www.ris.gov.tw/rs-opendata/api/v1/datastore/ODRP019/114?page={i}'
 d=json.load(open(sys.argv[1]+str(i)) if len(sys.argv)>1 else urllib.request.urlopen(url))
 assert int(d['page'])==i
 rows+=d['responseData']
assert len(rows)==len(set(r['district_code'] for r in rows))==int(d['totalDataSize'])
pop=collections.Counter()
for r in rows:pop[r['site_id'].replace('臺','台')]+=sum(int(v) for k,v in r.items() if k.endswith(('_m','_f')))
towns=data('boundary')['towns']
print(len(pop),sum(pop.values()),len(towns),set(pop)-{c+t for c,t,_,_ in towns})
print([(c,t) for c,t,_,_ in towns if c+t not in pop])
from shapely.geometry import Point,Polygon
from shapely.strtree import STRtree
areas=[];names=[];zones={}
for c,t,xy,rings in towns:
 if c=='桃園市':t=t[:-1]+'區'
 k=(c+t).replace('頭份鎮','頭份市').replace('員林鎮','員林市')
 if k not in pop:continue
 zones[k]=xy
 for ring in rings:areas.append(Polygon(ring).buffer(0));names.append(k)
tree=STRtree(areas)
cells=collections.defaultdict(collections.Counter)
def add(x,y,w):
 for i in tree.query(Point(x,y),predicate='within'):
  cells[names[i]][round(x,2),round(y,2)]+=w;break
for line in data('road'):
 for x,y in line:add(x,y,1)
places=data('places')
for typ,ring in places['use']:
 if typ=='residential':add(*Polygon(ring).representative_point().coords[0],30)
for _,x,y,typ in places['poi']:add(x,y,2)
out=[]
for k,xy in zones.items():
 a=cells[k].most_common(32) or [(xy,1)]
 left=pop[k];total=sum(w for _,w in a)
 for (x,y),w in a:
  n=round(left*w/total);out.append([x,y,n]);left-=n;total-=w
missing={k:v for k,v in pop.items() if k not in zones}
print(len(out),missing,sum(a[2] for a in out))
json.dump(dict(year=2025,unmapped=missing,totals=pop,cells=out),open(root/'population.json','w'),ensure_ascii=False,separators=(',',':'))
