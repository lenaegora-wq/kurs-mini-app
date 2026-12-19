import test from 'node:test'
import assert from 'node:assert/strict'
import {rank,search} from './search.mjs'
const now=Date.now()
const point=(lat,bid,ask)=>({lat,lng:0,data:{USD:[bid,ask]},date:now/1000,workmodes:{worknow:true}})
const near=point(.001,460,462)
const far=point(.004,461,463)
const calculate=(points,buy=false)=>rank(points,[0,0],'USD',buy,now)
test('При продаже USD выгоднее высокий курс покупки',()=>{
 const r=calculate([near,far])
 assert.equal(r.best.rate,461)
 assert.equal(r.nearest.rate,460)
 assert.equal(r.radius,1)
})
test('При покупке USD выгоднее низкий курс продажи',()=>assert.equal(calculate([near,far],true).best.rate,462))
test('Исключаются опт, закрытые, устаревшие и далёкие пункты',()=>{
 const r=calculate([{...near,wholesale:true},{...near,date:now/1000-21601},{...near,workmodes:{closed:true,worknow:true}},point(.05,465,470),point(0,0,0)])
 assert.equal(r.count,0)
})
test('При одинаковом курсе выигрывает ближний пункт',()=>{
 const r=calculate([point(.02,460,462),near])
 assert.equal(r.radius,3)
 assert.equal(r.best.lat,.001)
})
test('За пределами покрытия сравнение недоступно',async()=>assert.equal(await search([0,0],'USD',true),null))
