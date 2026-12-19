'use strict'
const $ = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
const names = new Intl.DisplayNames(['ru'], {type:'currency'})
const nameOf = c => {
  const name = ({USD:'Доллар США', CNY:'Китайский юань',GBP:'Фунт стерлингов',AED:'Дирхам ОАЭ'})[c] || names.of(c)
  return name[0].toUpperCase()+name.slice(1)
}
const read = (key, fallback) => {
  try {return JSON.parse(localStorage.getItem('kurs:'+key)) ?? fallback} catch {return fallback}
}
function save(key,value) {
  try { localStorage.setItem('kurs:'+key,JSON.stringify(value)) } catch {}
}
const series = new Map([...archive,...read('history',[])])
const codes = ['USD','EUR','CNY','GBP','AED','TRY','KZT','JPY',...Object.keys(archive.at(-1)[1])]
const currencies = [...new Set(codes)]
const favorites = new Set(read('favorites',[]))
let [from,to] = read('pair',['USD','RUB'])
let rows, rates, previous, mode, timer, source = 'a'
const format = (n,min=2,max=min) => n.toLocaleString('ru-RU',{minimumFractionDigits:min,maximumFractionDigits:max})
const pretty = n => format(n,2,n && n<1 ? Math.min(12,3-Math.floor(Math.log10(n))) : 2)
const flag = c => '<img alt="" src="flags/'+c+'.svg">'
const icon = id => '<svg><use href="#'+id+'"/></svg>'
function notify(message){
  clearTimeout(timer)
  $('notice').textContent=message
  $('notice').hidden=false
  timer=setTimeout(()=>$('notice').hidden=true,3000)
}
for(let i=0;i<36;i++){
  const line=document.createElementNS('http://www.w3.org/2000/svg','path')
  line.setAttribute('d',`M 90 ${340+i*2} C 320 ${315-i*6}, 330 ${-80+i*13}, 530 ${35+i*6}`)
  $('waves').append(line)
}
function fit(){
  for(const field of [$('a'),$('b')]){
    field.style.fontSize='39px'
    while(field.scrollWidth>field.clientWidth+1 && parseInt(field.style.fontSize)>15)
      field.style.fontSize=parseInt(field.style.fontSize)-1+'px'
  }
}
function convert(){
  const target=source==='a'?'b':'a'
  const raw=$(source).value.replace(/\s/g,'').replace(',','.')
  const factor=source==='a'?rates[from]/rates[to]:rates[to]/rates[from]
  const n=Number(raw)*factor
  $(target).value=raw && Number.isFinite(n)?pretty(n):''
  fit()
}
for(const id of ['a','b']){
  const input=$(id)
  input.onfocus=()=>input.select()
  input.oninput=()=>{
    source=id
    const [int,...fraction]=input.value.replace(/[^0-9.,]/g,'').split(/[.,]/)
    const clean=int.slice(0,12)+(fraction.length?','+fraction.join('').slice(0,10):'')
    if(input.value!==clean) input.value=clean
    convert()
  }
}
function renderPair(){
  $('from').innerHTML=flag(from)+from+icon('down')
  $('to').innerHTML=flag(to)+to+icon('down')
  const k=rates[from]/rates[to]
  $('ratio').textContent='1 '+from+' = '+format(k,2,Math.max(4,3-Math.floor(Math.log10(k))))+' '+to
  save('pair',[from,to])
  convert()
}
function choose(c){
  if(mode==='list'){
    from=c
    to='RUB'
    window.scrollTo({top:0,behavior:'smooth'})
  }else if(mode==='swap'||(mode==='from'?to:from)===c){
    ;[from,to]=[to,from]
  }else if(mode==='from') from=c
  else to=c
  source='a'
  dialog.close()
  renderPair()
}
function chart(c,color){
  const values=rows.filter(([day])=>Date.parse(rows.at(-1)[0])-Date.parse(day)<=35*86400000).map(r=>r[1][c]).filter(Number.isFinite)
  if(values.length<3)return ''
  const low=Math.min(...values),range=Math.max(...values)-low||1
  const path=values.map((v,i)=> (i?'L':'M')+(i*98/(values.length-1)).toFixed(1)+' '+(29-25*(v-low)/range).toFixed(1)).join(' ')
  return `<svg class="chart" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="g${c}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".24"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${path} L98 38 H0 Z" fill="url(#g${c})"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>`
}
function display(picker=false){
  const box=$(picker?'options':'list')
  const q=$('query').value.trim().toLowerCase()
  const all=picker && mode!=='list'?['RUB',...currencies]:currencies
  box.replaceChildren()
  for(const c of all){
    if(!rates[c]) continue
    const name=nameOf(c)
    if(picker?!((c+' '+name).toLowerCase().includes(q)):($('fav').ariaPressed==='true'&&!favorites.has(c)))continue
    const change=(rates[c]/previous[c]-1)*100
    const color=change<0?'#ff808c':change>0?'#62e3b2':'#abb3bd'
    const row=document.createElement('div')
    row.className='row'
    const button=document.createElement('button')
    button.className='item'
    button.innerHTML=flag(c)+'<span class="info"><b>'+c+'</b><span class="name">'+name+'</span></span>'
    if(!picker)button.innerHTML+=chart(c,color)+`<span class="price">${pretty(rates[c])} ₽<span style="color:${color}">${change>0?'+':''}${format(change)}%</span></span>`
    button.onclick=()=>{if(!picker) mode='list';choose(c)}
    row.append(button)
    if(c!=='RUB'){
      const pin=document.createElement('button')
      pin.className='pin'
      pin.innerHTML=icon('star')
      pin.setAttribute('aria-label','Избранное '+c)
      pin.setAttribute('aria-pressed',favorites.has(c))
      pin.onclick=()=>{
        if(favorites.has(c))favorites.delete(c)
        else favorites.add(c)
        save('favorites',[...favorites])
        pin.setAttribute('aria-pressed',favorites.has(c))
        display()
      }
      row.append(pin)
    }
    box.append(row)
  }
  if(!box.children.length)box.textContent=picker?'Валюта не найдена':'Нажмите звёздочку рядом с валютой, чтобы добавить её в избранное.'
}
function openPicker(type){
  mode=type
  $('title').textContent=type==='list'?'Поиск валюты':'Выберите валюту'
  $('query').value=''
  display(true)
  $('options').scrollTop=0
  dialog.showModal()
}
$('from').onclick=()=>openPicker('from')
$('to').onclick=()=>openPicker('to')
$('find').onclick=()=>openPicker('list')
$('query').oninput=()=>display(true)
$('close').onclick=()=>dialog.close()
$('swap').onclick=()=>{mode='swap';choose()}
$('fav').onclick=()=>{
  $('fav').setAttribute('aria-pressed',$('fav').ariaPressed!=='true')
  display()
}
function render(){
  rows=[...series].sort(([a],[b])=>a.localeCompare(b)).slice(-17)
  const [day,last]=rows.at(-1)
  rates={...last,RUB:1}
  previous=rows.at(-2)[1]
  if(!rates[from]||!rates[to]){from='USD';to='RUB'}
  $('date').textContent='ЦБ РФ · '+new Date(day+'T12:00:00Z').toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  renderPair()
  display()
}
async function refresh(manual=false){
  if($('reload').disabled)return
  $('reload').disabled=true
  try{
    const response=await fetch('https://www.cbr-xml-daily.ru/daily_json.js',{signal:AbortSignal.timeout(9000),cache:manual?'reload':'default'})
    if(!response.ok)throw Error()
    const {Date:day,PreviousDate,Valute}=await response.json()
    const current={},prev={}
    for(const c of currencies){
      const v=Valute[c]
      if(v?.Value>0 && v.Nominal>0 && v.Previous>0){
        current[c]=v.Value/v.Nominal
        prev[c]=v.Previous/v.Nominal
      }
    }
    if(!current.USD||!current.EUR)throw Error()
    series.set(PreviousDate.slice(0,10),prev)
    series.set(day.slice(0,10),current)
    render()
    save('history',rows)
    if(manual)notify('Курсы обновлены')
  }catch{
    notify('Нет связи с источником. Показаны сохранённые курсы.')
  }finally{$('reload').disabled=false}
}
$('reload').onclick=()=>refresh(true)
window.addEventListener('resize',fit)
document.fonts.ready.then(fit)
render()
refresh()
window.addEventListener('load',()=>{
  const tg=window.Telegram?.WebApp
  tg?.ready()
  tg?.expand()
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
