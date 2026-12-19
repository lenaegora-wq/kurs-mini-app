import test from 'node:test'
import assert from 'node:assert/strict'
test('Меню, выбор пары, геопозиция и открытие Mini App',async()=>{
 const originalFetch=globalThis.fetch
 const originalToken=process.env.TELEGRAM_BOT_TOKEN
 process.env.TELEGRAM_BOT_TOKEN='test-token'
 const messages=[]
 let finish
 const done=new Promise(resolve=>{finish=resolve})
 const now=Math.floor(Date.now()/1000)
 const updates=['/start','📍 Найти обменник','Отдаю тенге за валюту','USD',{latitude:43.25,longitude:76.94},'/rates'].map((value,i)=>({
   update_id:i+1,message:{date:now,chat:{type:'private',id:1},...(typeof value==='string'?{text:value}:{location:value})}
 }))
 globalThis.fetch=async(url,params)=>{
   if(url.includes('city=kaskelen'))return new Response('',{status:503})
   if(url==='https://kurs.kz/site/index?city=almaty'){
     const item={date:now,lat:43.251,lng:76.94,workmodes:{worknow:true},data:{USD:[455,460]},name:'Тест'}
     return new Response('var punkts = '+JSON.stringify([item])+';')
   }
   const method=url.split('/').pop()
   const args=JSON.parse(params.body)
   if(method==='getUpdates'&&args.offset){finish();return new Promise(()=>{})}
   if(method==='sendMessage')messages.push(args)
   return Response.json({ok:true,result:method==='getUpdates'?updates:{username:'test'}})
 }
 try{
   await import('./main.mjs')
   await done
   assert.equal(messages.length,6)
   assert.equal(messages[3].reply_markup.keyboard[0][0].request_location,true)
   assert.match(messages[4].text,/1 USD = 460 ₸/)
   assert.match(messages[4].text,/Часть данных недоступна/)
   assert.equal(messages[5].reply_markup.inline_keyboard[0][0].web_app.url,'https://lenaegora-wq.github.io/kurs-mini-app/')
 }finally{
   globalThis.fetch=originalFetch
   if(originalToken===undefined)delete process.env.TELEGRAM_BOT_TOKEN
   else process.env.TELEGRAM_BOT_TOKEN=originalToken
 }
})
