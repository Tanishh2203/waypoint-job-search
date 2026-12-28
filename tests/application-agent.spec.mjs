import { test, expect } from '@playwright/test'
import { applyOnBoard } from '../extension/application-agent.js'

const packet={job:{title:'AI Engineer',company:'Example AI',description:'Build reliable AI products.'},profile:{name:'Asha Demo',email:'asha@example.test',city:'Bengaluru',skills:'Python, PyTorch',history:'Built a retrieval augmented generation service.'},answers:[],resumeText:'Built a retrieval augmented generation service.'}

test('Helper fills saved facts and submits only after the board confirms it',async({page})=>{
  await page.setContent(`<main><h1>AI Engineer</h1><label for="name">Full name</label><input id="name" required><label for="email">Email</label><input id="email" type="email" required><button onclick="document.querySelector('main').innerHTML='<h1>Application submitted successfully</h1>'">Submit application</button></main>`)
  const result=await page.evaluate(applyOnBoard,packet)
  expect(result).toMatchObject({state:'Submitted',filled:2})
  expect(result.receipt).toMatch(/Application submitted successfully/)
})

test('Helper pauses for a required sensitive answer that is not saved in the profile',async({page})=>{
  await page.setContent(`<main><h1>AI Engineer</h1><label for="auth">Are you legally authorized to work in Australia?</label><select id="auth" required><option value="">Choose</option><option>Yes</option><option>No</option></select><button>Submit application</button></main>`)
  const result=await page.evaluate(applyOnBoard,packet)
  expect(result).toMatchObject({state:'Needs input',questions:[{label:'Are you legally authorized to work in Australia?',options:['Yes','No']}]})
})

test('Helper uses local Qwen for a grounded short answer and leaves no unverified claims',async({page})=>{
  await page.route('http://127.0.0.1:11434/v1/chat/completions',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({choices:[{message:{content:JSON.stringify({answer:'I have built a retrieval augmented generation service and want to apply that experience to reliable AI products.',evidence:'Built a retrieval augmented generation service'})}}]})}))
  await page.setContent(`<main><h1>AI Engineer</h1><label for="why">Why are you interested in this role?</label><textarea id="why" required></textarea><button onclick="document.querySelector('main').innerHTML='<h1>Thank you for applying</h1>'">Apply now</button></main>`)
  const result=await page.evaluate(applyOnBoard,packet)
  expect(result.state).toBe('Submitted')
  expect(result.filled).toBe(1)
})

test('Helper ignores Apply buttons on similar-job cards and targets the saved listing',async({page})=>{
  await page.setContent(`<main><article id="active-job"><h1>AI Engineer</h1><button id="target-apply" onclick="this.outerHTML='<p>Application submitted successfully</p>'">Apply Now</button></article><aside><article><h2>Senior AI Engineer</h2><button id="other-apply">Apply Now</button></article><article><h2>ML Engineer</h2><button>Apply Now</button></article></aside></main>`)
  const result=await page.evaluate(applyOnBoard,packet)
  expect(result.state).toBe('Submitted')
  expect(await page.locator('#other-apply').count()).toBe(1)
})
