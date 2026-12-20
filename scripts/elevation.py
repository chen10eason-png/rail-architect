from PIL import Image
import math,subprocess,concurrent.futures
def t(p):
 x,y=p;subprocess.run(['curl','-Ls','https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/%s/%s.png'%(x,y),'-o','/tmp/%s_%s.png'%(x,y)])
with concurrent.futures.ThreadPoolExecutor(8) as e:list(e.map(t,[(x,y) for x in range(212,215) for y in range(108,113)]))
