import json,math
def load(f):return json.load(open('/tmp/rail/'+f))
stations=[];services=[];known={};aliases={'台北車站':'台北','高雄車站':'高雄','高鐵台中站':'新烏日','高鐵台中':'新烏日','高鐵台南':'沙崙','高鐵新竹':'六家','高鐵苗栗':'豐富','高鐵左營':'新左營','左營／高鐵':'新左營','左營/高鐵':'新左營','高鐵桃園站':'高鐵桃園'}
def add(op,id,name,x,y):
 if op=='krtc' and id=='R16':name='新左營'
 name=name.replace('臺','台');key=aliases.get(name,name)
 for s in stations:
  if aliases.get(s['name'],s['name'])==key and math.hypot(s['lon']-x,s['lat']-y)<.007:
   if op=='thsr' and name.startswith('高鐵'):s['display']=name+'／'+s['name']
   known[op,id]=s['id'];return
 sid='tw:'+op+':'+id;known[op,id]=sid
 stations.append(dict(name=name,lon=x,lat=y,id=sid,demand=200 if key in ['台北','高雄','台中','台南','板橋'] else 100 if key in ['嘉義','新竹','桃園','花蓮','新左營','新烏日','南港','宜蘭','台東','屏東'] else 35))
def line(op,ids,name,t,km=None):
 stops=[known[op,i] for i in ids];s=dict(id='tw:svc:'+str(len(services)),name=name,type=t,stops=stops)
 if km:s['distances']=km
 services.append(s)
for op in 'tra thsr trtc ntmc tymc krtc klrt tmrt afr'.split():
 rows=load(op+'.station')
 for i,a in enumerate(rows):
  id=a['StationID']
  if op=='afr':add(op,id,a['StationName']['Zh_tw'],a['StationPosition']['PositionLon'],a['StationPosition']['PositionLat'])
  else:add(op,id,('高鐵' if op=='thsr' and i>=3 else '')+a['name'],a['lon'],a['lat'])
 ids=[a['StationID'] for a in rows]
 if op=='afr':
  line(op,ids[:18],'阿里山林鐵本線','heritage');line(op,['378','379'],'沼平線','heritage');line(op,['378','380','381'],'祝山線','heritage');line(op,['378','377'],'神木線','heritage');continue
 if op=='thsr':line(op,ids,'台灣高鐵','hsr');continue
 for a in load(op+'.line'):
  if op=='tra':
   t=[z for z in a['station'] if z['ID']!='1001'];key=a['LineID'];name=dict(CZ='成追線',EL='東部幹線',JJ='集集線',LJ='六家線',NW='內灣線',PX='平溪線',SA='深澳線',SH='沙崙線',SL='南迴及屏東線',SU='蘇澳線',WL='西部幹線').get(key,'海線')
   line(op,[s['ID'] for s in t],'台鐵 '+name,'commuter',[round(abs(b['TD']-a['TD']),3) for a,b in zip(t,t[1:])])
   if key in ['WL','EL','SL']:
    indices=[i for i,s in enumerate(t) if i==0 or i==len(t)-1 or s['name'].replace('臺','台') in '松山 南港 台北 板橋 桃園 中壢 新竹 竹南 苗栗 豐原 台中 彰化 員林 斗六 嘉義 新營 台南 新左營 高雄 瑞芳 宜蘭 羅東 花蓮 玉里 池上 關山 潮州 枋寮 知本'.split()]
    line(op,[t[i]['ID'] for i in indices],name+' 快車（模擬）','intercity',[round(abs(t[j]['TD']-t[i]['TD']),3) for i,j in zip(indices,indices[1:])])
  else:
   for r in a['Route']:
    if r['Direction'] or r['RouteID'] in ['BL-2','R-2','G-2','A-2']:continue
    line(op,r['Stations'],a['LineName']['Zh_tw']+' '+r['RouteID'],{'klrt':'light-rail','tymc':'airport'}.get(op,'metro'))
for n,x,y,_,_,_,ref,_ in json.load(open('/tmp/layers.json'))['stop']:
 if ref.startswith(('V','K')):add('lrt',ref,n,x,y)
for ids,name in [(['V%02d'%i for i in range(1,12)],'淡海綠山線'),(['V%02d'%i for i in [1,2,3,4,5,6,7,8,9,28,27,26]],'淡海藍海線'),(['K%02d'%i for i in range(1,10)],'安坑輕軌')]:line('lrt',ids,name,'light-rail')
add('cargo','a','台中港',120.52,24.28);add('cargo','b','高雄港',120.28,22.6)
line('cargo',['a','b'],'港口貨運（假想）','freight')
stations=[s for s in stations if any(s['id'] in l['stops'] for l in services)]
print(len(stations),len(services));print([s['name'] for s in stations if not s['lon'] or not 118<s['lon']<123]);print([s['name'] for s in services if any(a==b for a,b in zip(s['stops'],s['stops'][1:]))])
json.dump(dict(stations=stations,services=services),open('src/packs/tw/services.json','w'),ensure_ascii=False,separators=(',',':'))
