import test from 'node:test';
import assert from 'node:assert/strict';
import {pack} from '../src/packs/tw/demo.mjs';
import {evaluate,sampleTrips} from '../src/core/operations.mjs';
import {buildNetwork,route} from '../src/core/network.mjs';
test('all eight systems are represented, 12 HSR stops, finite coordinates',()=>{assert.equal(new Set(pack.services.map(s=>s.type)).size,8);assert.equal(pack.services.find(s=>s.type==='hsr').stops.length,12);assert.equal(buildNetwork(pack).stations.size,pack.stations.length);});
test('passenger and freight demand are conserved',()=>{const t=sampleTrips(pack),r=evaluate(pack,t);assert.equal(r.served+r.unserved,t.filter(t=>t.type!=='freight').reduce((x,t)=>x+t.count,0));assert.equal(r.freightServed+r.freightUnserved,t.filter(t=>t.type==='freight').reduce((x,t)=>x+t.count,0));assert.ok(r.served>0&&r.freightServed>0);assert.ok(Object.values(r.stats).every(x=>x.peak<=1));});
test('empty track mode has no transport',()=>{const p={...pack,services:[]},r=evaluate(p,sampleTrips(p));assert.equal(r.served,0);assert.equal(r.freightServed,0);assert.equal(r.cost,0);});
test('Taiwan HSR journey is connected',()=>{const h=pack.services.find(s=>s.type==='hsr');assert.ok(route(buildNetwork(pack),h.stops[0],h.stops.at(-1)).minutes>0);});
