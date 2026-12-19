// Coordinates stay in the bot process. Only the city slug is sent to Kurs.kz.
const cities = {
  almaty:[43.24,76.92], astana:[51.14,71.43], aksu:[52.04,76.93],
  aktobe:[50.28,57.17],karaganda:[49.8,73.1],kaskelen:[43.2,76.62],
  kokshetau:[53.28,69.38],kostanai:[53.22,63.63],kyzylorda:[44.85,65.5],
  pavlodar:[52.29,76.95],petropavlovsk:[54.87,69.15],ridder:[50.34,83.51],
  saryagash:[41.46,69.17],semei:[50.41,80.25],taldykorgan:[45.02,78.37],
  taraz:[42.9,71.37],temirtau:[50.05,72.96],turkestan:[43.3,68.27],
  uralsk:[51.23,51.37],oskemen:[49.95,82.62],shymkent:[42.32,69.59],
  ekibastuz:[51.73,75.32],zharkent:[44.17,80],merke:[42.87,73.18],
  toretam:[45.65,63.32],korday:[43.03,74.71]
}
export function distance([a,b],[x,y]){
  const r=Math.PI/180
  const h=Math.sin((a-x)*r/2)**2 + Math.cos(a*r)*Math.cos(x*r)*Math.sin((b-y)*r/2)**2
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
}
const cache = new Map()
async function load(city){
  const cached=cache.get(city)
  if(cached && Date.now()-cached.time<180000)return cached.points
  const url='https://kurs.kz/site/index?city='+city
  const response=await fetch(url,{signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error('Source unavailable')
  const html=await response.text()
  const points=JSON.parse(html.match(/var\s+punkts\s*=\s*(\[.*?\]);\s*$/m)?.[1]??'null')
  if(!Array.isArray(points))throw Error('Unexpected format')
  cache.set(city,{time:Date.now(),points})
  return points
}
export function rank(points,origin,code,buy,now=Date.now()){
  const items=[]
  for(const p of points){
    const age=now/1000-p.date
    const [bid,ask]=p.data?.[code]??[]
    const km=distance(origin,[p.lat,p.lng])
    if(!(km<=5 && age>=-60 && age<=21600 && bid>0 && ask>=bid))continue
    if(p.wholesale || p.gray || p.workmodes?.closed || !p.workmodes?.worknow)continue
    items.push({...p,km,rate:Number(buy?ask:bid)})
  }
  items.sort((a,b)=>a.km-b.km)
  const nearest=items[0]
  const radius=[1,3].find(r=>items.filter(i=>i.km<=r).length>=2)??5
  const nearby=items.filter(i=>i.km<=radius)
  nearby.sort((a,b)=>(buy?a.rate-b.rate:b.rate-a.rate)||a.km-b.km)
  return {nearest,best:nearby[0],count:nearby.length,radius}
}
export async function search(origin,code,buy){
  const areas=Object.keys(cities).filter(c=>distance(origin,cities[c])<=35)
  if(!areas.length)return null
  const sources=await Promise.allSettled(areas.map(load))
  const available=sources.filter(s=>s.status==='fulfilled')
  if(!available.length)throw Error('Source unavailable')
  const result=rank(available.flatMap(s=>s.value),origin,code,buy)
  return {...result,partial:available.length<areas.length}
}
