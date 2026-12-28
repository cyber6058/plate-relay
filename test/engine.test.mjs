import test from 'node:test'
import assert from 'node:assert/strict'
import {solve,parseList,alternate,change} from '../public/engine.js'
const inv=(...weights)=>weights.map(weight=>({weight,pairs:1}))
const demo={a:[50,50,50],b:[60,60,60],bar:20,inventory:inv(25,20,15,10,5,2.5,1.25)}
test('six alternating turns have a 10 move saving',()=>{
  const plan=solve(demo)
  assert.equal(plan.relay.totalMoves,12)
  assert.equal(plan.baseline.totalMoves,22)
  assert.equal(plan.saved,10)
  assert.deepEqual(plan.relay.steps[1].after,[15,5])
  assert.deepEqual(plan.relay.steps[1].keep,[15])
  assert.deepEqual(plan.relay.steps[2].remove,[5])
})
test('starting from 50, changing to 60 and back costs 4 instead of 8',()=>{
  const p=solve({...demo,a:[50,50],b:[60]})
  for(const mode of ['baseline','relay']) assert.equal(p[mode].totalMoves-p[mode].steps[0].moves,mode==='relay'?4:8)
})
test('same plate outside changed inner plates has to be removed',()=>{
  assert.deepEqual(change([25,10,5,2.5],[25,15,2.5]),{keep:[25],remove:[2.5,5,10],add:[15,2.5],moves:10})
})
test('insufficient slots and unavailable pairs are respected',()=>{
  assert.equal(solve({...demo,slots:1}).saved,0)
  assert.equal(solve({...demo,inventory:inv(20,15)}).saved,0)
  assert.throws(()=>solve({...demo,a:[50.1]}),e=>e.set.who==='A'&&e.neighbors[0]===50&&e.neighbors[1]===52.5)
  assert.throws(()=>solve({...demo,a:[19]}),e=>e.neighbors.join()==='20')
  assert.throws(()=>solve({...demo,b:[900]}),e=>e.neighbors.length===1)
})
test('bare bar, single player and identical sets',()=>{
  assert.equal(solve({...demo,a:[20,20],b:[],inventory:[]}).relay.totalMoves,0)
  assert.equal(solve({...demo,a:[50,50],b:[]}).relay.totalMoves,2)
  assert.equal(solve({...demo,a:[],b:[50,50]}).relay.totalMoves,2)
  assert.deepEqual(alternate([25],[40,55,55],'B').map(x=>x.who),['B','A','B','B'])
})
test('decimal precision and repeated sizes',()=>{
  const plan=solve({...demo,a:[20.6],b:[20.2],inventory:[{weight:.1,pairs:3}]})
  assert.equal(plan.relay.totalMoves,10)
  assert.deepEqual(plan.relay.steps[0].after,[.1,.1,.1])
  assert.deepEqual(parseList('50, 65.25 48.125','A'),[50,65.25,48.125])
})
test('invalid input never results in a partial session',()=>{
  for(const val of ['-10','0','50,m','50.0001','NaN','1e2','20,'.repeat(17)]) assert.throws(()=>parseList(val,'A'))
  for(const data of [{a:[],b:[]},{inventory:inv(10,10)},{slots:0},{bar:0},{inventory:[{weight:5,pairs:9}]}])
    assert.throws(()=>solve({...demo,...data}))
})
// Deliberately independent path search over all allowed stacks of [6, 4, 2, 2] kg.
test('every 4-turn sequence on a small rack matches direct exhaustive search',()=>{
  const rack=[6,4,2,2], loads=new Map()
  for(let mask=0;mask<16;mask++){
    const stack=rack.filter((_,i)=>mask&(1<<i))
    const total=20+2*stack.reduce((sum,x)=>sum+x,0)
    if(!loads.has(total)) loads.set(total,[])
    loads.get(total).push(stack)
  }
  const enumerate=(values,stack=[])=>{
    if(!values.length) return 0
    return Math.min(...loads.get(values[0]).map(load=>{
      let n=0
      for(let i=1;i<=Math.min(load.length,stack.length);i++)
        if(load.slice(0,i).join()===stack.slice(0,i).join()) n=i
      return 2*(stack.length+load.length-2*n)+enumerate(values.slice(1),load)
    }))
  }
  const targets=[...loads.keys()]
  let checks=0
  for(const a of targets)for(const b of targets)for(const c of targets)for(const d of targets) {
    const inventory=[...inv(6,4),{weight:2,pairs:2}]
    const p=solve({bar:20,a:[a,c],b:[b,d],inventory})
    assert.equal(p.relay.totalMoves,enumerate([a,b,c,d]))
    assert.ok(p.saved>=0)
    for(const step of p.relay.steps) {
      const stack=step.before.slice()
      for(const plate of step.remove) assert.equal(stack.pop(),plate)
      stack.push(...step.add)
      assert.deepEqual(stack,step.after)
      assert.equal(stack.reduce((s,x)=>s+2*x,20),step.total)
    }
    checks++
  }
  assert.equal(checks,4096)
})
