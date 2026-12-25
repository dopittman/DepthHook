import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const dir=path.resolve('packages/media')
await mkdir(dir,{recursive:true})
const background=(await readFile('Art/town-winch-master.png')).toString('base64')
const browser=await chromium.launch()
try {
  for(const [name,width,height] of [['header',920,430],['small',462,174],['main',1232,706],['vertical',748,896]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
    await page.setContent('<style>*{box-sizing:border-box}body{margin:0;width:100vw;height:100vh;position:relative;background:#0b1716}img{height:100%;width:100%;object-fit:cover;object-position:62% center}h1{position:absolute;inset:auto 0 0;margin:0;padding:13vh 0 6vh;text-align:center;background:linear-gradient(transparent,#081411ed);color:#f7ddb3;font:700 12vw Georgia,serif;letter-spacing:-.065em;line-height:1;text-shadow:0 3px 2px #101a14}</style><img src="data:image/png;base64,'+background+'"><h1>Gravehook</h1>')
    await page.locator('img').evaluate(i=>i.decode())
    await page.screenshot({path:path.join(dir,'capsule-'+name+'.png')})
    await page.close()
  }
} finally {await browser.close()}
