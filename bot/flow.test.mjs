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
 const updates=['/start','📍 Найти обменник','Казахстан','Отдаю тенге за валюту','USD',{latitude:43.25,longitude:76.94},'/rates','/exchange','Все страны','Далее →','Турция',{latitude:41.0123,longitude:28.9823}].map((value,i)=>({
   update_id:i+1,message:{date:now,chat:{type:'private',id:1},...(typeof value==='string'?{text:value}:{location:value})}
 }))
 globalThis.fetch=async(url,params)=>{
   if(url.includes('photon.komoot.io')){
     assert.ok(!url.includes('41.0123'))
     return Response.json({features:['TR','BG'].map(countrycode=>({geometry:{coordinates:[28.982,41.013]},properties:{countrycode,name:'Test Istanbul',osm_value:'bureau_de_change'}}))})
   }
   if(url.includes('city=kaskelen'))return new Response('',{status:503})
   if(url==='https://kurs.kz/site/index?city=almaty'){
     const item={date:now,lat:43.251,lng:76.94,workmodes:{worknow:true},data:{USD:[455,460]},name:'Тест'}
     return new Response('var punkts = '+JSON.stringify([item])+';')
   }
   const method=url.split('/').pop()
   const args=JSON.parse(params.body)
   if(method==='getUpdates'&&args.offset){finish();return new Promise(()=>{})}
   if(method==='sendMessage')messages.push(args)
   return Response.json({ok:true,result:method==='getUpdates'?updates:{username:'Change_for_travel_bot'}})
 }
 try{
   await import('./main.mjs')
   await done
   assert.equal(messages.length,12)
   assert.equal(messages[4].reply_markup.keyboard[0][0].request_location,true)
   assert.match(messages[5].text,/1 USD = 460 ₸/)
   assert.match(messages[5].text,/Часть данных недоступна/)
   assert.equal(messages[6].reply_markup.inline_keyboard[0][0].web_app.url,'https://lenaegora-wq.github.io/kurs-mini-app/')
   assert.match(messages[9].text,/2\/21/)
   assert.match(messages[11].text,/Test Istanbul/)
 }finally{
   globalThis.fetch=originalFetch
   if(originalToken===undefined)delete process.env.TELEGRAM_BOT_TOKEN
   else process.env.TELEGRAM_BOT_TOKEN=originalToken
 }
})
