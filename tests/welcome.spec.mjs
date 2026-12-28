// The welcome page of the online website, before anybody signs in.
import { test, expect } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { buildSite } from './fixtures/build-site.mjs'

const site='https://waypoint.example.test',engine='https://engine.example.test'
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'}
let folder
test.beforeAll(async({},info)=>{
  folder=info.outputPath('site')
  await buildSite(folder,engine)
})
async function open(browser,options={},path='/'){
  const context=await browser.newContext(options),page=await context.newPage(),problems=[],asked=[]
  page.on('pageerror',error=>problems.push(error.message))
  page.on('console',message=>{if(['error','warning'].includes(message.type()))problems.push(message.text())})
  const policy=JSON.parse(readFileSync('deploy/vercel.json','utf8')).headers[0].headers.find(header=>header.key==='Content-Security-Policy').value.replace('http://127.0.0.1:4317',engine)
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!==site){asked.push(url.origin+url.pathname);return route.fulfill({json:{clientId:'test',nonce:'n',open:true,contact:'help@example.test'},headers:{'Access-Control-Allow-Origin':site}})}
    const file=join(folder,url.pathname),found=extname(url.pathname)&&existsSync(file)?file:join(folder,'index.html')
    return route.fulfill({contentType:types[extname(found)],headers:{'Content-Security-Policy':policy},body:readFileSync(found)})
  })
  await page.goto(site+path)
  return {page,problems,asked,chapter:name=>page.locator('.demo-controls').getByRole('button',{name,exact:true})}
}
// A press lasts half a second, so look at every frame: which button is pressed,
// and is the tip of the drawn cursor on it?
const watchPresses=page=>page.evaluate(()=>{
  window.presses=[]
  const look=()=>{
    const goal=document.querySelector('.demo-window .now [data-at].pressed'),last=window.presses.at(-1),name=goal?.dataset.at
    if(goal){
      const tip=document.querySelector('.d-cursor > div').getBoundingClientRect(),box=goal.getBoundingClientRect()
      const on=tip.left>=box.left&&tip.left<=box.right&&tip.top>=box.top&&tip.top<=box.bottom
      if(last?.name!==name)window.presses.push({name,on});else last.on||=on
    }
    requestAnimationFrame(look)
  }
  look()
})

for(const [device,options] of [['computer',{viewport:{width:1440,height:900}}],['phone',{viewport:{width:360,height:740},isMobile:true,hasTouch:true}]]){
  test('the film plays by itself, and its cursor meets every button, on a '+device,async({browser})=>{
    const {page,problems,asked,chapter}=await open(browser,options)
    await expect(page.getByRole('heading',{name:'Find jobs that fit you. Apply in a few clicks.'})).toBeVisible()
    if(device==='phone')await page.locator('.demo').evaluate(film=>scrollTo(0,film.getBoundingClientRect().top+scrollY-80))
    const window=page.locator('.demo-window')
    await watchPresses(page)
    // Nobody presses anything here.
    await expect.poll(()=>page.evaluate(()=>window.presses),{timeout:30000}).toEqual(['google','save','pick','tailor','apply'].map(name=>({name,on:true})))
    await expect(window.getByText('Your application to Paper Kite was sent')).toBeVisible()
    await expect(chapter('Apply')).toHaveAttribute('aria-current','step')
    // And it starts again.
    await expect(chapter('Sign in')).toHaveAttribute('aria-current','step',{timeout:9000})
    expect(problems).toEqual([]);expect(asked).toEqual([])
    await page.context().close()
  })
}

test('you can stop the film, choose a part, and scroll through the page to the start button',async({browser})=>{
  const {page,problems,chapter}=await open(browser,{viewport:{width:1280,height:800}})
  await expect(page.locator('.w-top')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
  await page.evaluate(()=>scrollTo(0,90))
  await expect(page.locator('.w-top')).toHaveCSS('background-color',/^rgba\(14, 59, 47, 0\.9/)
  await chapter('Shape your resume').click()
  await expect(page.locator('.d-job.now')).toBeVisible()
  await page.getByRole('button',{name:'Pause the demo'}).click()
  const before=await page.locator('.d-cursor').getAttribute('style')
  await page.waitForTimeout(3000)
  expect(await page.locator('.d-cursor').getAttribute('style')).toBe(before)
  await page.getByRole('button',{name:'Play the demo'}).click()
  await expect(page.locator('.d-tailored.in')).toBeVisible({timeout:8000})

  await page.getByRole('link',{name:'See how it works'}).click()
  await expect(page.getByRole('heading',{name:/Many job.boards/})).toBeInViewport()
  for(const [index,name] of [/Many job.boards/,'See why a job fits you','Only fresh jobs'].entries()){
    await page.locator('.w-scene').nth(index).evaluate(scene=>scene.scrollIntoView({block:'center'}))
    await expect(page.getByRole('heading',{name})).toBeInViewport()
    await expect.poll(()=>page.locator('.w-scene').nth(index).evaluate(scene=>Number(scene.style.getPropertyValue('--p')))).toBeGreaterThan(.93)
    await expect(page.locator('.w-mark.reached')).toHaveCount(index+1)
  }
  await page.getByRole('heading',{name:'Your turn'}).scrollIntoViewIfNeeded()
  await page.locator('.w-end').getByRole('link',{name:'Get started'}).click()
  await expect(page).toHaveURL(site+'/signin')
  await expect(page.locator('.hosted-card').getByRole('button')).toHaveText(['Continue with Google'])
  await page.goBack()
  await expect(page.getByRole('heading',{name:/^Find jobs that fit you/,level:1})).toBeVisible()
  expect(problems).toEqual([])
  await page.context().close()
})

test('without motion, and on small screens, everything is there and nothing sticks out',async({browser})=>{
  const {page,problems,chapter}=await open(browser,{viewport:{width:1280,height:800},reducedMotion:'reduce'})
  await expect(page.getByRole('button',{name:'Play the demo'})).toBeVisible()
  await expect(page.locator('.d-cursor')).toHaveCount(0)
  await chapter('Apply').click()
  await expect(page.locator('.demo-window').getByText('Your application to Paper Kite was sent')).toBeVisible()
  await expect(page.locator('.w-mark.reached')).toHaveCount(3)
  await expect(page.locator('.s-gather .s-line').last()).toHaveCSS('opacity','1')
  expect(problems).toEqual([])
  await page.context().close()

  for(const width of [320,390,700,900,1024,1920]){
    const {page}=await open(browser,{viewport:{width,height:800}})
    await expect(page.getByRole('heading',{level:1})).toBeVisible()
    await page.locator('.w-end').scrollIntoViewIfNeeded()
    await expect(page.locator('.w-top').getByRole('link',{name:'Get started'})).toBeInViewport({ratio:1})
    const out=await page.evaluate(()=>[document.querySelector('.w-intro h1 span+span i'),...document.querySelectorAll('.w-words, .w-scene, .demo, .w-start, .w-end li')].filter(Boolean).filter(item=>{const box=item.getBoundingClientRect();return box.left<-1||box.right>innerWidth+1}).map(item=>item.className||item.tagName))
    expect(out,'at '+width).toEqual([])
    expect(await page.evaluate(()=>{scrollTo(500,scrollY);return scrollX}),'at '+width).toBe(0)
    await page.context().close()
  }
})
