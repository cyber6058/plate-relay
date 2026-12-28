// Integer thousandths of the selected unit keep plate arithmetic exact.
const ticks = x => Math.round(Number(x) * 1000)
const units = n => n / 1000
export const limits = { slots: 8, types: 8, sets: 16, weight: 1500 }

function mass(value, label, zero = false) {
  const v = Number(value)
  if (!/^\d+(\.\d{1,3})?$/.test(String(value).trim()) || v < 0 || v > limits.weight || (!zero && !v))
    throw new Error(label + ': enter a positive weight up to 1,500 with at most 3 decimals.')
  return ticks(v)
}

export function parseList(input, name) {
  const s = String(input).trim()
  if (!s) return []
  const arr = s.split(/[,;，、\s]+/)
  if (arr.length > limits.sets) throw new Error(name + ' can have up to 16 sets.')
  return arr.map((x, i) => units(mass(x, name + ', set ' + (i+1))))
}

export function alternate(a, b, first = 'A') {
  const queue = []
  for (let i=0; i<Math.max(a.length, b.length); ++i) {
    for (const id of (first === 'B' ? ['B','A'] : ['A','B'])) {
      const data = id === 'A' ? a : b
      if (i<data.length) queue.push({who:id, index:i+1, count:data.length, total:data[i]})
    }
  }
  return queue
}

// A shared inner prefix stays on the bar. Both sleeves mirror each other.
export function change(from, to) {
  let n = 0
  while (n<from.length && n<to.length && from[n] === to[n]) n++
  return {
    keep: from.slice(0, n),
    remove: from.slice(n).reverse(),
    add: to.slice(n),
    moves: 2*(from.length+to.length-2*n)
  }
}

function catalog(bar, inventory, slots) {
  const table = new Map()
  if (!Array.isArray(inventory) || inventory.length > limits.types)
    throw new Error('Use up to eight different plate sizes.')
  const types = inventory.map(({weight, pairs}) => {
    const weightTicks = mass(weight, 'Plate')
    if (!Number.isInteger(pairs) || pairs < 0 || pairs > limits.slots)
      throw new Error('Use whole pairs from 0 to 8.')
    return [weightTicks, pairs]
  }).sort((a,b)=>b[0]-a[0])
  if (new Set(types.map(p=>p[0])).size !== types.length)
    throw new Error('Combine duplicate sizes into one plate count.')
  if (!Number.isInteger(slots) || slots < 1 || slots > limits.slots)
    throw new Error('Choose 1 to 8 plates per side.')
  const stack=[]
  // Enumerate every admissible inside-out load once, largest plate first.
  function visit(index, total) {
    if (index === types.length || stack.length === slots) {
      if (!table.has(total)) table.set(total, [])
      table.get(total).push(stack.slice())
      return
    }
    const [weight, count] = types[index]
    const n = Math.min(count, slots-stack.length)
    for(let i=0;i<n;i++) stack.push(weight)
    for(let i=n;i>=0;i--) {
      visit(index+1,total+2*i*weight)
      if (i) stack.pop()
    }
  }
  visit(0, bar)
  for (const loads of table.values()) loads.sort((a,b)=>a.length-b.length)
  return table
}

// For a fixed common prefix k the per-side transition price is |old|+|new|-2k.
// The cheapest previous cost plus |old| under each prefix can be cached in a trie.
// This avoids pairwise comparisons. Break ties by total loaded plate count.
function trie(previous) {
  const root = {}
  function offer(node, state) {
    const v = state.cost+state.load.length
    if (!node.best || v<node.v || (v===node.v && state.occupied<node.best.occupied)) {
      node.best = state
      node.v = v
    }
  }
  for (const state of previous) {
    let node = root
    offer(node,state)
    for (const w of state.load) {
      node = node[w] ??= {}
      offer(node,state)
    }
  }
  return root
}

function optimum(options) {
  let previous = [{load:[],cost:0,occupied:0,prev:null}]
  for (const loads of options) {
    const root = trie(previous)
    previous = loads.map(load => {
      let node = root, prev = root.best, cost = root.v+load.length
      for(let i=0; i<load.length; ++i) {
        node=node[load[i]]
        if (!node) break
        const v = node.v+load.length-2*(i+1)
        if (v<cost || (v===cost && node.best.occupied<prev.occupied)) {
          prev=node.best
          cost=v
        }
      }
      return {load,cost,occupied:prev.occupied+load.length,prev}
    })
  }
  previous.sort((a,b)=>a.cost-b.cost || a.occupied-b.occupied)
  const result=[]
  for (let p=previous[0]; p.prev; p=p.prev) result.push(p.load)
  return result.reverse()
}

export function solve({a,b,bar,inventory,slots=8,first='A'}) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length>limits.sets || b.length>limits.sets)
    throw new Error('Use up to 16 sets per lifter.')
  const queue = alternate(a,b,first)
  if (!queue.length) throw new Error('Add at least one set to start.')
  const table = catalog(mass(bar,'Bar'),inventory,slots)
  const weights = [...table.keys()].sort((a,b)=>a-b)
  const options = queue.map(set => {
    const v = mass(set.total,'Lifter ' + set.who + ', set ' + set.index)
    if (table.has(v)) return table.get(v)
    const alternatives = [weights.findLast(w=>w<v),weights.find(w=>w>v)].filter(x=>x!==undefined).map(units)
    const err = new Error(set.who+' · set '+set.index+' ('+set.total+') cannot be loaded. Available: '+alternatives.join(' or ')+'. Edit the set or rack.')
    err.neighbors = alternatives
    err.set = set
    throw err
  })
  function plan(loads) {
    let totalMoves=0, before=[]
    const steps = loads.map((raw,i) => {
      const after = raw.map(units)
      const action = change(before,after)
      totalMoves += action.moves
      const step = {...queue[i], before, after, ...action}
      before=after
      return step
    })
    return {totalMoves,steps}
  }
  const relay=plan(optimum(options))
  const baseline=plan(options.map(loads=>loads[0]))
  return {relay,baseline,saved:baseline.totalMoves-relay.totalMoves}
}
