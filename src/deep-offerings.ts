import type { Profile } from './contract.js'
import { record, requireField } from './profile-definitions.js'
import type { ExpeditionTarget } from './campaign-content.js'

const sources = { 'mawspawn':'Mantle essence', 'ossuary-saint':'Choir essence', 'hollow-leviathan':'Pale essence' } as const
export type OfferingTarget = keyof typeof sources
export const offeringSources = Object.keys(sources) as OfferingTarget[]
export interface DeepOffering { runId:string, target:OfferingTarget }
export function availableOfferings(profile:Profile) {
  const offered = new Set(profile.offerings?.map(o=>o.runId+'/'+o.target))
  return (profile.campaign?.history??[]).flatMap(run=>offeringSources.filter(t=>run.banked.includes(t) && !offered.has(run.id+'/'+t)).map(target=>({runId:run.id,target})))
}
export function deepBalance(profile:Profile) {
  return Object.fromEntries(offeringSources.map(target=>[sources[target],profile.offerings?.filter(o=>o.target===target).length??0]))
}
export function giveOffering(profile:Profile,runId:string,target:OfferingTarget):Profile {
  requireField(!profile.campaign?.active && profile.survey?.status!=='active' && profile.contract?.status!=='active','Return to town to offer a trophy')
  if (profile.offerings?.some(o=>o.runId===runId && o.target===target)) return profile
  requireField(availableOfferings(profile).some(o=>o.runId===runId && o.target===target),'A banked boss trophy is required')
  return {...profile,offerings:[...profile.offerings??[],{runId,target}]}
}
export function validateOfferings(profile:Profile) {
  if(profile.offerings===undefined)return
  requireField(Array.isArray(profile.offerings),'Invalid offerings')
  const ids=new Set<string>()
  for(const o of profile.offerings) {
    requireField(record(o) && Object.hasOwn(sources,o.target) && profile.campaign?.history.some(r=>r.id===o.runId && r.banked.includes(o.target as ExpeditionTarget)),'Unearned offering')
    const key=o.runId+'/'+o.target
    requireField(!ids.has(key),'Duplicate offering')
    ids.add(key)
  }
}
export function mountOfferings(host:HTMLElement,commit:(update:(p:Profile)=>Profile)=>void) {
  host.innerHTML='<summary>The Deep · offerings</summary><p data-voice></p><label>Banked trophy <select></select></label><button type="button">Offer trophy</button><p data-essence></p>'
  const select=host.querySelector('select')!,give=host.querySelector('button')!
  let available:DeepOffering[]=[]
  give.onclick=()=>{
    const chosen=available[Number(select.value)]
    if(chosen) commit(p=>giveOffering(p,chosen.runId,chosen.target))
  }
  return (p:Profile|undefined, blocked:boolean,view:string)=>{
    host.hidden=!p?.campaign?.history.some(r=>r.banked.includes('ossuary-saint')) || view!=='workshop' || Boolean(p.campaign.active)
    if(host.hidden||!p)return
    available=availableOfferings(p)
    select.replaceChildren(...available.map((o,i)=>new Option(o.target+' · '+o.runId,String(i))))
    select.disabled=give.disabled=blocked||!available.length||p.survey?.status==='active'
    const gifts=p.offerings?.length??0
    host.querySelector('[data-voice]')!.textContent=[
      'Below the winch, a second chain moves. Leave a boss trophy to hear what holds its other end.',
      '“I remember the first hand that paid out this line.”',
      '“They called me a weight so they could forget I was listening.”',
      '“Bring back what the dark kept. I will remember their names.”',
    ][Math.min(3,gifts)]
    host.querySelector('[data-essence]')!.textContent=Object.entries(deepBalance(p)).filter(([,v])=>v).map(([name,n])=>n+' '+name).join(' · ')
  }
}
