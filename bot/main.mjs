import {search} from './search.mjs'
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
const mapSearch=()=>({inline_keyboard:[
  [{text:'Открыть поиск на карте',url:'https://www.google.com/maps/search/?api=1&query=currency+exchange+near+me'}],
  [rates]
]})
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
  if(text===find||text==='/exchange'){
    sessions.delete(id)
    return send(id,'Какую валюту вы отдаёте? Сейчас сравнение доступно для обмена с тенге в городах Казахстана. В других странах можно найти точки на карте.',
      keyboard([[{text:'Отдаю валюту за тенге'}],[{text:'Отдаю тенге за валюту'}],[{text:'Другая страна'}]]))
  }
  if(text==='Другая страна'){
    sessions.delete(id)
    return send(id,'Откройте карту и разрешите ей определить ваше положение. Для этого региона у меня нет проверенных курсов отдельных точек.',mapSearch())
  }
  if(['Отдаю валюту за тенге','Отдаю тенге за валюту'].includes(text)){
    const buy=text.startsWith('Отдаю тенге')
    sessions.set(id,{buy,until:Date.now()+600000})
    return send(id,buy?'Какую валюту хотите получить?':'Какую валюту хотите обменять?',keyboard([pairs.slice(0,3),pairs.slice(3)].map(row=>row.map(text=>({text})))))
  }
  if(s && s.until>Date.now() && pairs.includes(text)){
    s.code=text
    return send(id,(s.buy?'KZT → '+text:text+' → KZT')+'\nОтправьте разовую геопозицию или точку на карте. Бот использует координаты для расчёта расстояний и не сохраняет их. Источнику курсов передаётся только город.',
      keyboard([[{text:'📍 Поделиться геопозицией',request_location:true}]]))
  }
  if(m.location && s?.code && s.until>Date.now()){
    sessions.delete(id)
    let result
    try{result=await search([m.location.latitude,m.location.longitude],s.code,s.buy)}
    catch{return send(id,'Источник курсов временно недоступен. Попробуйте позже или откройте карту.',mapSearch())}
    if(!result?.best)return send(id,result?'В пределах 5 км нет открытых точек со свежим розничным курсом для этой пары.':'Для этой местности сравнение курсов пока недоступно.',mapSearch())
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
run().catch(e=>{console.error('Запуск остановлен.',/^Telegram \d+$|^Webhook already configured$/.test(e.message)?e.message:'Проверьте соединение и токен.');process.exitCode=1})
