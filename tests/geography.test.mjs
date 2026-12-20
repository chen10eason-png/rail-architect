import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {pack} from '../src/packs/tw/demo.mjs';
import {buildNetwork,route} from '../src/core/network.mjs';
const path='src/packs/tw/';
const net=JSON.parse(readFileSync(path+'services.json'));
const services=net.services.map(s=>({...pack.types[s.type],...s}));
test('Taiwan geographic pack and islands',()=>{
 for(const file of ['boundary','rail','river','road','places','relief']){
 const v=JSON.parse(gunzipSync(Buffer.from(readFileSync(path+file+'.txt','utf8'),'base64')));
 if(file==='boundary'){assert.equal(v.counties.length,22);for(const name of ['澎湖縣','金門縣','連江縣'])assert.ok(v.counties.some(c=>c[0]===name&&c[1].length))}
 else assert.ok(Object.keys(v).length);
 }
});
test('all passenger stops reachable and rail mileage valid',()=>{
 const n=buildNetwork({...net,services:services.filter(s=>s.type!=='freight')});
 const visited=new Set(['tw:tra:1000']);for(const id of visited)for(const e of n.adjacency.get(id))visited.add(e.to);
 for(const s of services){
 if(s.distances){assert.equal(s.distances.length,s.stops.length-1);assert.ok(s.distances.every(d=>Number.isFinite(d)&&d>0))}
 if(s.type!=='freight')assert.ok(s.stops.every(id=>visited.has(id)),s.name);
 }
 assert.equal(services.find(s=>s.type==='hsr').stops.length,12);
 assert.ok(route(n,'tw:tra:1000','tw:tra:4340').legs.some(e=>services.find(s=>s.id===e.service).type==='hsr'));
});
