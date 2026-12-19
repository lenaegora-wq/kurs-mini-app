import {search} from './search.mjs'
import {countries,name,match,nearby} from './countries.mjs'
import {setTimeout as delay} from 'node:timers/promises'

const token=process.env.TELEGRAM_BOT_TOKEN
if(!token) throw Error('Set TELEGRAM_BOT_TOKEN or run start.ps1')
const url='https://lenaegora-wq.github.io/kurs-mini-app/'
const rates={text:'📈 Курсы валют',web_app:{url}}
const find='📍 Найти обменник'
const menu={keyboard:[[{text:find}],[rates]],resize_keyboard:true}
const back={text:'В меню'}
const keyboard=rows=>({keyboard:[...rows,[back]],resize_keyboard:true})
const pairs=['USD','EUR','RUB','CNY','GBP','KGS']
const sessions=new Map()
setInterval(()=>{for(const [id,s] of sessions)if(s.until<Date.now())sessions.delete(id)},60000).unref()

async function telegram(method,body){
  const res=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(45000)
  })
  const data=await res.json()
  if(!data.ok)throw Error('Telegram '+data.error_code)
  return data.result
}
const send=(chat_id,text,reply_markup=menu)=>telegram('sendMessage',{chat_id,text,reply_markup,link_preview_options:{is_disabled:true}})
const mapSearch=(code,origin,items=[])=>({inline_keyboard:[
  ...items.map((p,i)=>[{text:'Маршрут №'+(i+1),url:'https://www.google.com/maps/dir/?api=1&destination='+p.lat+','+p.lon+'&travelmode=walking'}]),
  [{text:'Искать рядом в Google Maps',url:'https://www.google.com/maps/search/currency+exchange/@'+origin.map(n=>n.toFixed(2)).join(',')+',15z'}],
  [rates]
]})
function countryMenu(list,page=0){
  const rows=[]
  const part=list.slice(page*12,page*12+12)
  for(let i=0;i<part.length;i+=2)rows.push(part.slice(i,i+2).map(c=>({text:name(c)})))
  const nav=[]
  if(page)nav.push({text:'← Назад'})
  if((page+1)*12<list.length)nav.push({text:'Далее →'})
  if(nav.length)rows.push(nav)
  if(list!==countries)rows.push([{text:'Все страны'}])
  return keyboard(rows)
}
async function localMap(id,origin,code,prefix){
  let items=[]
  try{items=await nearby(origin,code)}catch{
    return send(id,prefix+' Поиск точек временно недоступен. Попробуйте открыть карту.',mapSearch(code,origin))
  }
  if(!items.length)return send(id,prefix+' В выбранной стране в радиусе 5 км точек на карте не найдено. Проверьте страну и геопозицию.',mapSearch(code,origin))
  const lines=items.map((p,i)=>[(i+1)+'. '+p.title+' · '+Math.round(p.km*1000)+' м',p.address,p.phone].filter(Boolean).join('\n'))
  return send(id,[name(code)+' · '+prefix,...lines,'Расстояние по прямой. Уточните часы работы и курс перед поездкой. © OpenStreetMap contributors · https://www.openstreetmap.org/copyright'].join('\n\n'),mapSearch(code,origin,items))
}
function describe(label,item,code){
  const time=new Date(item.date*1000).toLocaleTimeString('ru',{timeZone:'Asia/Almaty',hour:'2-digit',minute:'2-digit'})
  return [label+' · '+item.name,item.address,
    '1 '+code+' = '+item.rate.toLocaleString('ru',{maximumFractionDigits:6})+' ₸',
    Math.round(item.km*1000)+' м по прямой · обновлено в '+time+' (UTC+5)',
    item.phones?.[0]].filter(Boolean).join('\n')
}
async function handle(m){
  if(m?.chat?.type!=='private'||m.from?.is_bot)return
  const id=m.chat.id,text=m.text?.trim()||''
  const s=sessions.get(id)
  if(text==='/rates'||text==='Курсы валют'){
    sessions.delete(id)
    return send(id,'Конвертер и курсы ЦБ РФ',{inline_keyboard:[[rates]]})
  }
  if(text===find||text==='/exchange'||text==='Все страны'||text==='Изменить страну'){
    const list=text==='Все страны'?countries:['KZ','TR','GE','TH','AE','RU','AM','UZ','CN','EG','VN','ID']
    sessions.set(id,{list,page:0,until:Date.now()+600000})
    return send(id,'В какой стране вы находитесь? Выберите кнопку или напишите название страны.',countryMenu(list))
  }
  if(s?.list&&s.until>Date.now()&&text&&!text.startsWith('/')&&text!==back.text){
    if(['← Назад','Далее →'].includes(text)){
      s.page=Math.max(0,Math.min(Math.ceil(s.list.length/12)-1,s.page+(text==='← Назад'?-1:1)))
      return send(id,'Выберите страну · '+(s.page+1)+'/'+Math.ceil(s.list.length/12),countryMenu(s.list,s.page))
    }
    const choices=match(text)
    if(choices.length!==1){
      s.list=choices.length?choices:countries
      s.page=0
      return send(id,choices.length?'Уточните страну':'Страна не найдена. Попробуйте другое название.',countryMenu(s.list))
    }
    s.country=choices[0]
    delete s.list
    if(s.country!=='KZ')return send(id,name(s.country)+' · Доступен поиск ближайших точек без сравнения курсов. Отправьте геопозицию или точку на карте. Для поиска Photon и ссылки Google Maps координаты округляются до 0,01°.',
      keyboard([[{text:'📍 Поделиться геопозицией',request_location:true}],[{text:'Изменить страну'}]]))
    return send(id,'Казахстан · Какую валюту вы отдаёте?',keyboard([[{text:'Отдаю валюту за тенге'}],[{text:'Отдаю тенге за валюту'}],[{text:'Изменить страну'}]]))
  }
  if(s?.country==='KZ'&&s.until>Date.now()&&['Отдаю валюту за тенге','Отдаю тенге за валюту'].includes(text)){
    const buy=text.startsWith('Отдаю тенге')
    sessions.set(id,{country:'KZ',buy,until:Date.now()+600000})
    return send(id,buy?'Какую валюту хотите получить?':'Какую валюту хотите обменять?',keyboard([pairs.slice(0,3),pairs.slice(3)].map(row=>row.map(text=>({text})))))
  }
  if(typeof s?.buy==='boolean' && s.until>Date.now() && pairs.includes(text)){
    s.code=text
    return send(id,(s.buy?'KZT → '+text:text+' → KZT')+'\nОтправьте разовую геопозицию или точку на карте. Kurs.kz получит только город. При отсутствии курсов для поиска Photon и ссылки Google Maps координаты округляются до 0,01°.',
      keyboard([[{text:'📍 Поделиться геопозицией',request_location:true}]]))
  }
  if(m.location && s?.country && (s.country!=='KZ'||s.code) && s.until>Date.now()){
    sessions.delete(id)
    const origin=[m.location.latitude,m.location.longitude]
    if(s.country!=='KZ')return localMap(id,origin,s.country,'Ближайшие точки без сравнения курсов.')
    let result
    try{result=await search([m.location.latitude,m.location.longitude],s.code,s.buy)}
    catch{return localMap(id,origin,s.country,'Источник курсов временно недоступен.')}
    if(!result?.best)return localMap(id,origin,s.country,'Нет свежих предложений по этой паре. Показываю точки без сравнения цен.')
    const {nearest,best,count,radius}=result
    const list=[[count===1?'Единственное предложение':best===nearest?'Лучший курс и ближайшая точка':'Лучший курс',best]]
    if(nearest!==best)list.push(['Ближайшая точка',nearest])
    const message=[(s.buy?'KZT → '+s.code:s.code+' → KZT')+' · радиус '+radius+' км · предложений '+count,
      ...list.map(([label,item])=>describe(label,item,s.code)),
      (result.partial?'Часть данных недоступна. ':'')+'Источник — Kurs.kz. Розничные курсы за последние 6 часов. Перед поездкой уточните курс, комиссию и наличие валюты по телефону.'].join('\n\n')
    return send(id,message,{inline_keyboard:[...list.map(([,p],i)=>[{text:i?'Маршрут к ближайшему':'Маршрут к обменнику',url:'https://www.google.com/maps/dir/?api=1&destination='+Number(p.lat)+','+Number(p.lng)+'&travelmode=walking'}]),[rates]]})
  }
  sessions.delete(id)
  return send(id,'Выберите действие. Для обмена наличных я сравню предложения рядом. Для быстрого пересчёта откройте «Курсы валют».')
}

async function run(){
  const profile=await telegram('getMe',{})
  if(profile.username.toLowerCase()!=='change_for_travel_bot')throw Error('Wrong bot')
  if((await telegram('getWebhookInfo',{})).url)throw Error('Webhook already configured')
  await telegram('setMyCommands',{commands:[{command:'start',description:'Главное меню'},{command:'exchange',description:'Найти обменник'},{command:'rates',description:'Курсы валют'}]})
  console.log('Бот запущен @'+profile.username)
  let offset=0
  while(true){
    try{
      const updates=await telegram('getUpdates',{offset,timeout:30,allowed_updates:['message']})
      for(const u of updates){
        offset=u.update_id+1
        if(u.message?.date*1000<Date.now()-600000)continue
        try{await handle(u.message)}catch{console.warn('Не удалось отправить ответ')}
      }
    }catch(error){
      if(['Telegram 401','Telegram 409'].includes(error.message))throw error
      await delay(5000)
    }
  }
}
run().catch(e=>{console.error('Запуск остановлен.',/^Telegram \d+$|^Webhook already configured$|^Wrong bot$/.test(e.message)?e.message:'Проверьте соединение и токен.');process.exitCode=1})
