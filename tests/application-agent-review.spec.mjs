// Problems found in an independent review on 22 December 2026. Each page here
// once led to a lost, repeated, blocked or wrongly reported application.
import { test, expect } from '@playwright/test'
import { applyOnBoard } from '../extension/application-agent.js'

const packet={job:{title:'AI Engineer',company:'Example',url:'https://www.naukri.com/job-listings-ai-engineer-example-221226000001'},profile:{name:'Ada Example',city:'Pune'},answers:[]}
const you=answers=>({...packet,answers:Object.entries(answers).map(([label,value])=>({label,value,origin:'You'}))})
// Every page counts the clicks on its own Apply button.
const job=(rest='',script='')=>`<main><section><h1>AI Engineer</h1><button id="apply">Apply</button></section>${rest}</main>
  <script>window.clicks=0;window.sent=[];document.querySelector('#apply').addEventListener('click',()=>{window.clicks++;${script}})</script>`
const run=async(page,content,data=packet)=>{
  await page.setContent(content)
  const result=await page.evaluate(applyOnBoard,{limit:20000,...data})
  return {...result,clicks:await page.evaluate(()=>window.clicks),sent:await page.evaluate(()=>window.sent)}
}
const done="document.querySelector('section').innerHTML='<h1>AI Engineer</h1><span>Applied</span>'"
test.beforeEach(()=>test.setTimeout(90000))

test('a menu entry named "Applied" is not a receipt',async({page})=>{
  const menu='<div><div class="top"><header><a href="/">Home</a><span>Applied</span></header><div><h1>AI Engineer</h1><button id="apply">Apply</button></div></div></div>'
  const result=await run(page,menu+`<script>window.clicks=0;document.querySelector('#apply').onclick=()=>{window.clicks++;document.body.innerHTML='Application submitted successfully'}</script>`)
  expect(result).toMatchObject({state:'Submitted',receipt:'Application submitted successfully',clicks:1})
})
test('"You have already applied to this job" next to the title settles the application',async({page})=>{
  expect(await run(page,job().replace('<button id="apply">Apply</button>','<p>You have already applied to this job</p><button id="apply" hidden>Apply</button>'))).toMatchObject({state:'Submitted',clicks:0})
})
test('a title that arrives late, contains HTML codes or was cut is still found',async({page})=>{
  const late=`<main><section></section></main><script>window.clicks=0;setTimeout(()=>{document.querySelector('section').innerHTML='<h1>R&D Engineer</h1><button>Apply</button>';document.querySelector('button').onclick=()=>{window.clicks++;document.body.innerHTML='Application submitted'}},3000)</script>`
  expect(await run(page,late,{...packet,job:{...packet.job,title:'R&amp;D Engineer'}})).toMatchObject({state:'Submitted',clicks:1})
  const long='AI Engineer '+'for language models and agents '.repeat(8)
  expect(await run(page,job('',done.replaceAll('AI Engineer',long)).replace('<h1>AI Engineer','<h1>'+long),{...packet,job:{...packet.job,title:long.slice(0,180)}})).toMatchObject({state:'Submitted',clicks:1})
})
test('confirmation words in the job description neither block nor confirm',async({page})=>{
  const text='<div class="job-description"><p>An application submitted without a portfolio is not read. Everyone who applied successfully last year is welcome.</p></div>'
  expect(await run(page,job(text,done))).toMatchObject({state:'Submitted',receipt:expect.stringContaining('Applied'),clicks:1})
  expect(await run(page,job(text),{...packet,limit:6000})).toMatchObject({state:'Unconfirmed',clicks:1})
  // A confirmation that is already on the page stops before any click.
  expect(await run(page,job('<p>Application submitted successfully</p>'))).toMatchObject({state:'Already applied',clicks:0})
})
test('the reCAPTCHA badge is ignored, and a real challenge still stops',async({page})=>{
  const frame=attributes=>`<iframe title="reCAPTCHA" ${attributes} srcdoc="x" width="200" height="60"></iframe>`
  expect(await run(page,job('<div class="grecaptcha-badge">'+frame('')+'</div>',done))).toMatchObject({state:'Submitted',clicks:1})
  expect(await run(page,job(frame('')))).toMatchObject({state:'Needs input',message:expect.stringContaining('security check'),clicks:0})
})
test('a request that appears after the click leaves the outcome open',async({page})=>{
  expect(await run(page,job('',"document.body.insertAdjacentHTML('beforeend','<p>Verify your email to continue</p>')"))).toMatchObject({state:'Unconfirmed',gate:expect.stringContaining('identity verification'),clicks:1})
})
test('a message that the click shows at once is reported',async({page})=>{
  expect(await run(page,job('',"document.body.insertAdjacentHTML('beforeend','<div role=alert>Something went wrong, try again</div>')"))).toMatchObject({state:'Unconfirmed',notice:'Something went wrong, try again',clicks:1})
})
test('a drawer with several steps asks for every open field and is completed',async({page})=>{
  // Nothing here is marked as required, and the options have no group.
  const script=`document.body.insertAdjacentHTML('beforeend','<div class=drawer><div><p>Can you start in January?</p><label><input type=radio name=a value=1>Yes</label><label><input type=radio name=a value=2>No</label></div><div><p>Is remote work fine for you?</p><input type=radio name=b id=b1><label for=b1>Yes</label><input type=radio name=b id=b2><label for=b2>No</label></div><label>Current city<input id=city></label><label>Referral code (optional)<input id=code></label><button id=next>Continue</button></div>');
    document.querySelector('#next').onclick=()=>{window.sent.push([...document.querySelectorAll('.drawer input:checked')].map(el=>el.labels[0].innerText).join(),document.querySelector('#city').value);
      document.querySelector('.drawer').innerHTML='<label>Why this role?<textarea id=why></textarea></label><button id=end>Submit</button>';
      document.querySelector('#end').onclick=()=>{window.sent.push(document.querySelector('#why').value);document.querySelector('.drawer').remove();${done}}}`
  const first=await run(page,job('',script))
  expect(first).toMatchObject({state:'Needs input',questions:[{label:'Can you start in January?',options:['Yes','No']},{label:'Is remote work fine for you?',options:['Yes','No']}],sent:[]})
  const second=await run(page,job('',script),you({'Can you start in January?':'Yes','Is remote work fine for you?':'No'}))
  expect(second).toMatchObject({state:'Needs input',questions:[{label:'Why this role?'}]})
  const third=await run(page,job('',script),you({'Can you start in January?':'Yes','Is remote work fine for you?':'No','Why this role?':'I like the work.'}))
  expect(third).toMatchObject({state:'Submitted',sent:['Yes,No','Pune','I like the work.'],clicks:1})
})
test('a box with its own list takes only an entry of that list',async({page})=>{
  const script=`document.body.insertAdjacentHTML('beforeend','<div role=dialog><label>Preferred city<input role=combobox id=city required></label><ul></ul><button id=end>Submit</button></div>');
    const box=document.querySelector('#city'),list=document.querySelector('[role=dialog] ul');let chosen='';
    box.oninput=()=>{chosen='';list.innerHTML=box.value?['Pune, Maharashtra','Mumbai, Maharashtra'].map(name=>'<li role=option>'+name+'</li>').join(''):'';list.querySelectorAll('li').forEach(el=>el.onclick=()=>{chosen=box.value=el.textContent;list.innerHTML=''})};
    document.querySelector('#end').onclick=()=>{window.sent.push(chosen);document.querySelector('[role=dialog]').remove();${done}}`
  const first=await run(page,job('',script),you({'Preferred city':'Pune'}))
  expect(first).toMatchObject({state:'Needs input',questions:[{label:'Preferred city',options:['Pune, Maharashtra','Mumbai, Maharashtra']}],sent:[]})
  expect(await run(page,job('',script),you({'Preferred city':'Pune, Maharashtra'}))).toMatchObject({state:'Submitted',sent:['Pune, Maharashtra'],clicks:1})
})
test('a form that sends its data to another website is left to you',async({page})=>{
  const script=`document.body.insertAdjacentHTML('beforeend','<form action="https://forms.example.org/x"><label>City<input required></label><button>Submit</button></form>');document.querySelector('form').onsubmit=event=>{event.preventDefault();window.sent.push('sent')}`
  expect(await run(page,job('',script),you({City:'Pune'}))).toMatchObject({state:'Needs input',message:expect.stringContaining('different website'),sent:[]})
})
test('a job title that starts with "Applied" is not a receipt',async({page})=>{
  const title='Applied AI Engineer',data={...packet,job:{...packet.job,title}}
  const content=job('<aside><h3>Similar jobs</h3><div><h2>Applied AI / Video Engineer</h2><button>Applied</button></div></aside>',done.replaceAll('AI Engineer',title)).replace('<h1>AI Engineer','<h1>'+title)
  expect(await run(page,content,{...data,probe:true})).toMatchObject({state:'Ready',clicks:0})
  expect(await run(page,content,data)).toMatchObject({state:'Submitted',clicks:1})
})
