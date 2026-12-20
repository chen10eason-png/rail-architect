import osmium as o,json,sys
from shapely.geometry import LineString
src=sys.argv[1]
tags={'railway':'rail subway light_rail narrow_gauge tram station halt tram_stop','highway':'motorway trunk primary','waterway':'river','natural':'water','aeroway':'aerodrome','tourism':'attraction','amenity':'hospital university','landuse':'industrial residential commercial','route':'train subway light_rail tram railway'}
f=o.filter.TagFilter(*[(k,v) for k,a in tags.items() for v in a.split()])
fp=o.FileProcessor(src).with_locations('sparse_mem_array').with_filter(f)
data={k:[] for k in ['rail','road','river','lake','use','poi','stop','route']}
for x in fp:
 t=x.tags; name=t.get('name:zh') or t.get('name') or '';r=t.get('railway')
 if x.is_relation():
  if t.get('route') in tags['route'].split():data['route'].append([name,t.get('ref'),t.get('route'),[[m.type,m.ref,m.role] for m in x.members if m.type=='n' and m.role.startswith('stop')]])
  continue
 if x.is_node() or r in ('station','halt','tram_stop'):
  if not name:continue
  if x.is_node():lon,lat=x.location.lon,x.location.lat
  else:
   pts=[(n.lon,n.lat) for n in x.nodes if n.location.valid()]
   if not pts:continue
   lon,lat=[sum(a)/len(a) for a in zip(*pts)]
  if r in ('station','halt','tram_stop'):data['stop'].append([name,lon,lat,x.id,t.get('operator',''),t.get('network',''),t.get('ref',''),r])
  elif t.get('amenity') or t.get('aeroway') or t.get('tourism'):data['poi'].append([name,lon,lat,t.get('amenity') or t.get('aeroway') or 'attraction'])
  continue
 if r in ('rail','subway','light_rail','narrow_gauge','tram'):k='rail'
 elif t.get('highway'):k='road'
 elif t.get('waterway'):k='river'
 elif t.get('natural')=='water':k='lake'
 else:k='use'
 pts=[(n.lon,n.lat) for n in x.nodes if n.location.valid()]
 if len(pts)<2:continue
 line=LineString(pts)
 if k in ['lake','use'] and (not line.is_closed or line.length<.022):continue
 data[k].append([r or t.get('landuse') or t.get('highway') or '',list(line.simplify(.0001 if k=='rail' else .0005).coords)])
print({k:len(v) for k,v in data.items()})
json.dump(data,open('/tmp/layers.json','w'),ensure_ascii=False)
