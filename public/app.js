import {parseList,solve} from './engine.js'
import {paint,barbell} from './render.js'
const $=id=>document.getElementById(id)
const put=(id,v)=>{$(id).textContent=v}
function el(tag,cls,text) {
  const n=document.createElement(tag)
  if(cls) n.className=cls
  if(text!==undefined) n.textContent=text
  return n
}
function icon(ref) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const use=document.createElementNS(svg.namespaceURI,'use')
  use.setAttribute('href','#'+ref)
  svg.append(use)
  return svg
}
const payload=$('payload')
let imported=null, problem=null, config=null
if(payload) {
  history.replaceState(null,'','/')
  const data=JSON.parse(payload.textContent)
  payload.textContent=''
  payload.remove()
  if(data.error) problem=data.error
  else if(data.routines?.length) imported=data
  else problem='empty'
}
const presets={
  kg:{bar:20,weights:[25,20,15,10,5,2.5,1.25],a:[50,50,50],b:[60,60,60]},
  lb:{bar:45,weights:[55,45,35,25,10,5,2.5],a:[115,115,115],b:[135,135,135]}
}
function rack(u) {
  return presets[u].weights.map((weight,i)=>({weight,pairs:i===1?4:1}))
}
function demo(u='kg') {
  return {name:'Bench press',unit:u,source:'Demo session',bar:presets[u].bar,
    a:[...presets[u].a],b:[...presets[u].b],inventory:rack(u),slots:8,first:'A'}
}
let session,result,turn,mode,editingImport=false
const num=x=>x+' '+session.unit
function start(data,solution=solve(data)) {
  session=data
  result=solution
  mode='relay'
  turn=0
  put('source',data.source)
  put('lift',data.name)
  put('bar',num(data.bar)+' bar')
  $('forget').hidden=!imported
  render()
}
function phrase(list) {
  const chunks=[]
  for(const w of list) {
    if(chunks.at(-1)?.w===w) chunks.at(-1).n++
    else chunks.push({w,n:1})
  }
  return chunks.map(p=>({weight:p.w,label:(p.n>1?p.n+'×':'')+p.w}))
}
function render() {
  const base=mode==='baseline'
  const {totalMoves,steps}=result[mode]
  const current=steps[turn]
  const next=steps[turn+1]
  const max=result.baseline.totalMoves, min=result.relay.totalMoves
  put('total',totalMoves)
  put('versus','vs '+(base?min:max))
  put('saving',result.saved ? (base?'+'+result.saved+' extra':result.saved+' saved') : 'Same moves')
  $('track').style.width=(max?totalMoves/max*100:0)+'%'
  $('relay').setAttribute('aria-pressed',String(!base))
  $('baseline').setAttribute('aria-pressed',String(base))
  $('switchTip').hidden=!base
  $('saving').classList.toggle('extra',base&&result.saved>0)
  put('progress','Turn '+(turn+1)+' / '+steps.length)
  put('athlete','Lifter '+current.who)
  put('athleteSet','Set '+current.index+' of '+current.count)
  put('lifter',current.who)
  $('lifter').classList.toggle('b',current.who==='B')
  put('mass',current.total)
  $('mass').classList.toggle('long',String(current.total).length>5)
  put('unit',session.unit)
  $('drawing').innerHTML=barbell(current,session.unit)
  $('stack').replaceChildren()
  for (const plate of phrase(current.after)) {
    const chip=el('span','chip',plate.label)
    const color=el('i')
    color.style.backgroundColor=paint(plate.weight,session.unit)
    chip.prepend(color)
    $('stack').append(chip)
  }
  if(!current.after.length) put('stack','Empty bar')
  put('stepTitle',turn===0?'Load each side':'Change each side')
  put('moves',current.moves+' moves total')
  const commands=$('instructions')
  commands.replaceChildren()
  function command(kind,text,klass='') {
    const line=el('div')
    line.append(el('span','direction '+klass,kind),el('span','',text))
    commands.append(line)
  }
  const describe=list=>phrase(list).map(p=>p.label).join(' + ')+' '+session.unit
  if(current.keep.length && current.moves) command('Keep',describe(current.keep),'keep')
  if(current.remove.length) command('Off',describe(current.remove),'off')
  if(current.add.length) command('On',describe(current.add))
  if(!current.moves) command('Hold',turn?'Keep the bar as is':'Start with the empty bar','keep')
  $('back').disabled=turn===0
  put('nextText',next?'Next · '+next.who+' · '+num(next.total):'Finish & restart')
  $('nextIcon').querySelector('use').setAttribute('href',next?'#arrow':'#reload')
  put('rounds',steps.length+(steps.length===1?' turn':' turns'))
  put('example','This session takes '+min+' moves with Relay and '+max+' when using the fewest plates per set.')
  const box=$('sequence')
  const rows = steps.map((s,i)=>{
    const btn=el('button')
    btn.setAttribute('aria-label','Turn '+(i+1)+', '+s.who+', '+num(s.total)+', '+s.moves+' moves')
    btn.setAttribute('aria-current',i===turn?'true':'false')
    const end=el('span','row-end')
    if(i===turn || i<turn) end.append(icon(i===turn?'arrow':'check'))
    else end.textContent=String(i+1)
    btn.append(el('span','badge'+(s.who==='B'?' b':''),s.who),el('strong','',num(s.total)),
      el('span','rowtag',i===0?'Start':s.moves?s.moves+' moves':'Hold'),end)
    btn.onclick=()=>go(i,true)
    return btn
  })
  box.replaceChildren(...rows)
  const item=rows[turn]
  const offset=item.getBoundingClientRect().top-box.getBoundingClientRect().top
  if(offset<0 || offset+item.offsetHeight>box.clientHeight) box.scrollTop+=offset-box.clientHeight/3
}

function go(i,jump=false) {
  turn=i
  render()
  if(jump) {
    $('sequence').children[turn].focus({preventScroll:true})
    if(matchMedia('(max-width:740px)').matches) document.querySelector('.board').scrollIntoView({block:'start'})
  }
}
$('next').onclick=()=>go((turn+1)%result[mode].steps.length)
$('back').onclick=()=>go(Math.max(0,turn-1))
for(const name of ['baseline','relay']) $(name).onclick=()=>{
  if(mode===name) return
  mode=name
  go(turn)
  if(matchMedia('(max-width:740px)').matches) document.querySelector('.board').scrollIntoView({block:'start'})
}
$('info').onclick=()=>$('about').showModal()
for (const b of document.querySelectorAll('.close')) b.onclick=()=>b.closest('dialog').close()
for(let i=1;i<=8;i++) $('slots').add(new Option(String(i),String(i)))

function addPlate(weight='',pairs=1) {
  const row=el('div','plate-row')
  const w=el('input'),n=el('input'),remove=el('button','icon')
  for (const field of [w,n]) {
    field.type='number'
    field.required=true
    field.autocomplete='off'
  }
  w.min='0.001';w.max='1500';w.step='0.001';w.inputMode='decimal';w.value=weight
  n.min='0';n.max='8';n.step='1';n.inputMode='numeric';n.value=pairs
  w.setAttribute('aria-label','Plate weight')
  n.setAttribute('aria-label','Number of pairs')
  remove.setAttribute('aria-label','Remove plate size')
  remove.type='button'
  remove.append(icon('x'))
  remove.onclick=()=>{row.remove();$('add').disabled=false}
  row.append(w,el('span','',$('measure').value),n,el('span','','pairs'),remove)
  $('inventory').append(row)
  $('add').disabled=$('inventory').childElementCount>=8
  return w
}
function fillRack(rows) {
  $('inventory').replaceChildren()
  $('add').disabled=false
  rows.forEach(p=>addPlate(p.weight,p.pairs))
}
$('add').onclick=()=>addPlate().focus()
function edit(data,hasImport=false) {
  editingImport=hasImport
  $('issue').hidden=true
  $('name').value=data.name
  $('measure').value=data.unit
  $('shaft').value=data.bar
  $('first').value=data.first
  $('slots').value=data.slots
  $('setA').value=data.a.join(', ')
  $('setB').value=data.b.join(', ')
  $('setA').placeholder=presets[data.unit].a.join(', ')
  $('setB').placeholder=presets[data.unit].b.join(', ')
  fillRack(data.inventory)
  $('setup').showModal()
  $('setup').scrollTop=0
}
$('edit').onclick=()=>edit(session,session.source.startsWith('Hevy'))
$('measure').onchange=()=>{
  const u=$('measure').value
  $('shaft').value=presets[u].bar
  fillRack(rack(u))
  $('setA').value='';$('setB').value=''
  $('setA').placeholder=presets[u].a.join(', ')
  $('setB').placeholder=presets[u].b.join(', ')
  editingImport=false
  showIssue('Units changed. The rack was reset. Enter your actual totals in '+u+'.')
}
function showIssue(text) {
  put('issue',text)
  $('issue').hidden=false
}
$('editor').onsubmit=e=>{
  e.preventDefault()
  try {
    const data={
      source:editingImport?'Hevy · edited':'Custom session',
      name:$('name').value.trim()||'Shared bar',
      unit:$('measure').value,
      bar:Number($('shaft').value),
      a:parseList($('setA').value,'Lifter A'),
      b:parseList($('setB').value,'Lifter B'),
      inventory:[...$('inventory').children].map(row=>({weight:Number(row.children[0].value),pairs:Number(row.children[2].value)})),
      first:$('first').value,slots:Number($('slots').value)
    }
    const solution=solve(data)
    start(data,solution)
    $('setup').close()
  } catch(err) {showIssue(err.message)}
}
function clearSession() {
  imported=null
  $('routine').replaceChildren()
  $('exercise').replaceChildren()
  $('inventory').replaceChildren()
  put('preview','');put('note','');put('issue','')
  $('issue').hidden=true
  $('importUnit').value='kg'
  $('editor').reset()
  $('oauth').reset()
  start(demo())
}
$('reset').onclick=$('forget').onclick=clearSession

const errors={
  state:'The sign-in expired or could not be verified. Start another import.',
  cancel:'Sign-in was cancelled. No data was imported.',
  code:'Missing authorization code. Start another import.',
  limit:'Hevy’s request limit was reached. Try again in five minutes.',
  exchange:'Hevy could not complete sign-in. Try again.',
  routines:'Could not read routines. Check read-routine permission.',
  network:'Hevy could not be reached. No data was imported.',
  empty:'No routines found. Create a weighted routine in Hevy or enter sets manually.'
}
function showConfig() {
  $('agree').hidden=$('authorize').hidden=!config?.ready
  $('authorize').disabled=!config?.ready
  $('availability').hidden=Boolean(config?.ready)
  put('availability',config?.ready?'':config?.review?'Hevy import is in limited testing. Open your invitation link in this browser or enter your sets manually.':config?'This demo runs without Hevy credentials. Enter set totals manually or use the sample session.':'Checking availability…')
}
function routine() { return imported.routines[Number($('routine').value)] }
function exercise() { return routine().exercises[Number($('exercise').value)] }
function enteredWeights() {
  const values=exercise()?.kg||[]
  if ($('importUnit').value==='kg') return values
  return values.map(w=>w==null ? null : Math.round(w/0.45359237*100)/100)
}
function showWeights() {
  const values=enteredWeights()
  const unit=$('importUnit').value
  const invalid=values.length<1 || values.length>16 || values.includes(null)
  put('preview',values.length ? 'Set totals in '+unit+' · '+values.map(v=>v??'—').join(', ')+(unit==='lb'?' (converted from kg to the nearest 0.01 lb)':'') : 'No weighted sets found.')
  put('note', (invalid?'Select a lift with 1–16 complete, positive set weights, or enter the sets by hand. ':'Confirm all weights and add a partner in the editor. ') + (imported.more?'Showing the first 50 routines.':''))
  $('choose').disabled=invalid
}
function showExercises() {
  $('exercise').replaceChildren(...routine().exercises.map((x,i)=>new Option(x.title,i)))
  showWeights()
}
$('routine').onchange=showExercises
$('exercise').onchange=showWeights
$('importUnit').onchange=showWeights
$('choose').onclick=()=>{
  const item=exercise()
  const unit=$('importUnit').value
  const data={...demo(unit),name:item.title,a:enteredWeights(),b:[]}
  if(session.unit===unit) Object.assign(data,{inventory:session.inventory,bar:session.bar,slots:session.slots})
  $('connect').close()
  edit(data,true)
}
function connect() {
  $('error').hidden=!problem
  put('error',errors[problem]||'')
  $('oauth').hidden=!!imported
  $('chooser').hidden=!imported
  showConfig()
  if (imported) {
    $('routine').replaceChildren(...imported.routines.map((x,i)=>new Option(x.title,i)))
    showExercises()
  }
  $('connect').showModal()
}
$('manual').onclick=()=>{ $('connect').close();edit(session) }
$('import').onclick=connect
start(demo())
if(imported || problem) connect()
fetch('/api/status',{cache:'no-store'}).then(r=>r.json()).then(data=>{config=data}).catch(()=>{config={ready:false}}).finally(showConfig)
window.addEventListener('pagehide',()=>{if(imported) clearSession()})
