import test from 'node:test';
import assert from 'node:assert/strict';
import {buildNetwork,route,distance} from '../src/core/network.mjs';
const stations=[{id:'a',lat:25,lon:121},{id:'b',lat:25.1,lon:121},{id:'c',lat:25.2,lon:121},{id:'d',lat:25.3,lon:121}];
const services=[{id:'x',headway:10,speed:60,stops:['a','b']},{id:'y',headway:20,speed:120,stops:['b','c']}];
test('transfer includes both waits and transfer penalty',()=>{const n=buildNetwork({stations,services});const r=route(n,'a','c');assert.equal(r.legs.length,2);assert.ok(Math.abs(r.minutes-(distance(stations[0],stations[1])+distance(stations[1],stations[2])/2+22))<1e-6);});
test('unreachable and same station',()=>{const n=buildNetwork({stations,services});assert.equal(route(n,'a','d'),null);assert.equal(route(n,'a','a').minutes,0);});
test('invalid service rejected',()=>assert.throws(()=>buildNetwork({stations,services:[{...services[0],headway:0}]})));
test('country-independent fixture',()=>{const s=stations.map(x=>({...x,lat:x.lat+10,lon:x.lon+15}));assert.ok(route(buildNetwork({stations:s,services}),'a','c'));});
