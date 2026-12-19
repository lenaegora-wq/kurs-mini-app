import {readFileSync} from 'node:fs'
import {distance} from './search.mjs'
const codes=JSON.parse(readFileSync(new URL('regions.json',import.meta.url)))
const names=new Intl.DisplayNames(['ru'],{type:'region'})
const english=new Intl.DisplayNames(['en'],{type:'region'})
const overrides={AE:'ОАЭ',US:'США',GB:'Великобритания',KR:'Южная Корея',TR:'Турция'}
export const name=c=>overrides[c]||names.of(c)
const normalize=s=>s.toLowerCase().replace(/ё/g,'е').trim()
export const countries=codes.sort((a,b)=>name(a).localeCompare(name(b),'ru'))
export function match(q){
  const key=normalize(q)
  const exact=countries.find(c=>[c,name(c),names.of(c),english.of(c)].some(x=>normalize(x)===key))
  return exact?[exact]:countries.filter(c=>[name(c),names.of(c),english.of(c)].some(x=>normalize(x).startsWith(key)))
}

const cache=new Map()
export async function nearby(origin,code){
  if(!countries.includes(code))throw Error('country')
  const center=origin.map(n=>n.toFixed(2)).join(',')
  const key=code+center
  let row=cache.get(key)
  if(!row||row.expires<Date.now()){
    const [lat,lon]=center.split(',')
    const query=new URLSearchParams({lat,lon,radius:'6',limit:'50',osm_tag:'amenity:bureau_de_change'})
    const res=await fetch('https://photon.komoot.io/reverse?'+query,{
      headers:{'User-Agent':'KursMiniApp/1.0 (https://github.com/lenaegora-wq/kurs-mini-app)'},signal:AbortSignal.timeout(9000)
    })
    if(!res.ok)throw Error('Map unavailable')
    const data=await res.json()
    const points=data.features.filter(f=>f.properties.countrycode===code&&f.properties.osm_value==='bureau_de_change'&&!/crypto|bitcoin|крипто|биткоин|\bUSDT\b/i.test(f.properties.name||''))
      .map(f=>({lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],tags:f.properties}))
    row={points,expires:Date.now()+900000}
    if(cache.size>=100)cache.delete(cache.keys().next().value)
    cache.set(key,row)
  }
  return row.points.map(p=>{
    const {lat,lon}=p.center||p
    const tags=p.tags||{}
    return {lat,lon,km:distance(origin,[lat,lon]),title:tags.name||tags.brand||'Обменный пункт',
      address:[tags.street,tags.housenumber].filter(Boolean).join(' '),phone:tags.phone||tags['contact:phone']}
  }).filter(p=>p.km<=5).sort((a,b)=>a.km-b.km).slice(0,3)
}
