import { spawnSync } from 'node:child_process'
import { stat } from 'node:fs/promises'
import path from 'node:path'

const dir=path.resolve('packages/media')
const sources=['verge-first-haul','titan','storm','thousand']
const inputs=[], filters=[]
for(const [i,name] of sources.entries()) {
  const file=path.join(dir,name+'.webm')
  await stat(file)
  const duration=Number(spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',file],{encoding:'utf8'}).stdout)
  if(!Number.isFinite(duration)||duration<=0)throw Error('Unreadable recording '+file)
  const start=i ? Math.max(0,duration*.60-3) : 0
  inputs.push('-ss',String(start),'-t',String(i?5.5:duration),'-i',file)
  filters.push('['+i+':v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x13211d,setsar=1,fps=30,format=yuv420p[v'+i+']')
}
const graph=filters.join(';')+';'+sources.map((_,i)=>'[v'+i+']').join('')+'concat=n=4:v=1:a=0[out]'
const result=spawnSync('ffmpeg',['-v','error','-y','-filter_complex_threads','1',...inputs,'-filter_complex',graph,'-map','[out]','-an','-threads','2','-c:v','libx264','-crf','21','-movflags','+faststart',path.join(dir,'gravehook-gameplay.mp4')],{stdio:'inherit'})
if(result.status!==0) throw Error('Gameplay trailer encode failed')
