import { test, expect } from '@playwright/test'
import { applicationTarget, sameApplication } from '../server/apply/targets.mjs'
import { progression, submissionControl, submissionResult, waitForForm } from '../server/apply/runner.mjs'

const packet={
  title:'Local test vacancy',
  profile:{name:'Jordan Applicant',email:'jordan@example.test',address1:'7 Sample Road',city:'Pune',country:'India',phone:'1234567890',links:'https://github.com/example'},
  answers:[{label:'Can you relocate?',value:'Yes',origin:'You'}],
  resume:Buffer.from('%PDF-1.4 fixture')
}
async function mockPortal(page,url,body){
  // Override every request from this isolated context. No real employer route is called.
  await page.route('**/*',route=>route.request().url()===url
    ? route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local application fixture</title><main>'+body+'</main>'})
    : route.abort())
  await page.goto(url)
}
const finalScript=`<script>function receive(){ window.sends=(window.sends||0)+1; document.querySelector('main').innerHTML='<h1>Thank you for applying!</h1>'; }</script>`

test('detects only trusted job URLs and preserves tenant and requisition identity',()=>{
  const target=applicationTarget('https://firm.wd5.myworkdayjobs.com/en-US/Careers/job/Pune/Engineer_R200')
  expect(target.provider).toBe('Workday')
  expect(sameApplication(target,target.url+'/apply')).toBeTruthy()
  expect(sameApplication(target,'https://another.wd5.myworkdayjobs.com/en-US/Careers/job/Pune/Engineer_R200')).toBeFalsy()
  expect(sameApplication(target,'https://firm.wd5.myworkdayjobs.com/en-US/Other/job/Pune/Engineer_R200')).toBeFalsy()
  expect(applicationTarget('https://www.naukri.com.example.test/job-listings-one-123456789012')).toBeNull()
  expect(applicationTarget('https://jobs.ashbyhq.com@localhost/firm/listing/application')).toBeNull()
})

test('Ashby attaches a PDF, fills approved answers, leaves optional consent alone, and records success after click',async({page})=>{
  const url='https://jobs.ashbyhq.com/fixture/7a3d9986-a88a-49f4-b363-8da21b893e30/application'
  const target=applicationTarget(url)
  await mockPortal(page,url,`
    <h1>Local test vacancy</h1><form onsubmit="event.preventDefault();receive()">
      <label for="_systemfield_name">Full Name</label><input id="_systemfield_name" required>
      <label for="_systemfield_email">Email</label><input type=email id="_systemfield_email" required>
      <label for="_systemfield_resume">Resume</label><input type=file id="_systemfield_resume" required>
      <label for="relocation">Can you relocate?</label><select id="relocation" required><option value="">Choose</option><option value="yes">Yes</option></select>
      <label for="privacy">Contact me about future roles</label><input type=checkbox id="privacy">
      <button type=submit>Submit Application</button>
    </form>`+finalScript)
  const session={}
  const result=await progression(page,target,packet,session,()=>{})
  expect(result.state).toBe('Ready for approval')
  expect(session.uploaded).toBeTruthy()
  await expect(page.getByLabel('Full Name')).toHaveValue(packet.profile.name)
  await expect(page.getByLabel('Can you relocate?')).toHaveValue('yes')
  await expect(page.getByLabel('Contact me about future roles')).not.toBeChecked()
  expect(await page.evaluate(()=>window.sends||0)).toBe(0)
  const before=await waitForForm(page)
  const button=await submissionControl(page,target,packet,result.action,before)
  await button.click()
  expect(await submissionResult(page,target,before,result.action,{timeout:800})).toMatchObject({state:'Submitted',receipt:'Thank you for applying!'})
  expect(await page.evaluate(()=>window.sends)).toBe(1)
})

test('Ashby leaves an unanswered employer question for the candidate',async({page})=>{
  const url='https://jobs.ashbyhq.com/fixture/7a3d9986-a88a-49f4-b363-8da21b893e30/application'
  await mockPortal(page,url,`<h1>Local test vacancy</h1><label for="question">Work authorization details</label><textarea required id="question"></textarea><button>Submit Application</button>`)
  const result=await progression(page,applicationTarget(url),packet,{},()=>{})
  expect(result).toMatchObject({state:'Needs input',questions:['Work authorization details']})
})

test('Workday waits for login, resumes approved fields, advances to review and confirms after submission',async({page})=>{
  const url='https://fixture.wd5.myworkdayjobs.com/en-US/External/job/Pune/Engineer_R23218'
  const target=applicationTarget(url)
  await mockPortal(page,url,`
    <h2>Local test vacancy</h2><button onclick="openEntry()">Apply</button>
    <script>
    const head='<h2>Local test vacancy</h2>';
    const main=()=>document.querySelector('main');
    function openEntry(){main().innerHTML='<div role="dialog"><h2>Start Your Application</h2><button onclick="signin()">Autofill with Resume</button></div>';}
    function signin(){history.pushState({},'',location.pathname+'/apply/autofillWithResume');main().innerHTML=head+'<h3>Create Account</h3><label for="pw">Password</label><input type=password id="pw"><button onclick="resumeStep()">Simulate candidate sign-in</button>';}
    function resumeStep(){main().innerHTML=head+'<p aria-current="step">Autofill with Resume</p><label for="resume">Resume/CV</label><input type=file id="resume" required><button onclick="contact()">Continue</button>';}
    function contact(){main().innerHTML=head+'<p aria-current="step">My Information</p><label for="first">First Name</label><input id="first" required><label for="last">Last Name</label><input id="last" required><label for="address">Address Line 1</label><input id="address" required><button onclick="review()">Save and Continue</button>';}
    function review(){window.address=document.querySelector('#address').value;main().innerHTML=head+'<h3>Review</h3><button onclick="receive()">Submit</button>';}
    </script>`+finalScript)
  const session={}
  expect((await progression(page,target,packet,session,()=>{})).state).toBe('Sign-in needed')
  await expect(page.getByLabel('Password')).toHaveValue('')
  await page.getByRole('button',{name:'Simulate candidate sign-in'}).click()
  const result=await progression(page,target,packet,session,()=>{})
  expect(result).toMatchObject({state:'Ready for approval',action:'submit'})
  expect(await page.evaluate(()=>window.address)).toBe('7 Sample Road')
  expect(await page.evaluate(()=>window.sends||0)).toBe(0)
  const before=await waitForForm(page)
  await (await submissionControl(page,target,packet,result.action,before)).click()
  expect((await submissionResult(page,target,before,'submit',{timeout:800})).state).toBe('Submitted')
})

test('Naukri distinguishes immediate native Apply, a questionnaire and external apply',async({page})=>{
  const url='https://www.naukri.com/job-listings-local-platform-test-123456789012'
  const target=applicationTarget(url)
  await mockPortal(page,url,`<h1>Local test vacancy</h1><button id=apply-button onclick="start()">Apply</button>
    <script>
    function start(){document.querySelector('main').innerHTML='<div role="dialog"><h1>Local test vacancy</h1><form onsubmit="event.preventDefault();receive()"><label for="q">Can you relocate?</label><input id=q required><button type=submit>Submit</button></form></div>';}
    </script>`+finalScript)
  const session={}
  const first=await progression(page,target,packet,session,()=>{})
  expect(first).toMatchObject({state:'Ready for approval',action:'naukri-apply'})
  const before=await waitForForm(page)
  await (await submissionControl(page,target,packet,first.action,before)).click()
  expect((await submissionResult(page,target,before,first.action,{timeout:800})).state).toBe('Needs input')
  expect(await page.evaluate(()=>window.sends||0)).toBe(0)
  const second=await progression(page,target,packet,session,()=>{})
  expect(second).toMatchObject({state:'Ready for approval',action:'submit'})
  const filled=await waitForForm(page)
  await (await submissionControl(page,target,packet,second.action,filled)).click()
  expect((await submissionResult(page,target,filled,second.action,{timeout:800})).state).toBe('Submitted')
  await page.evaluate(()=>{document.querySelector('main').innerHTML='<h1>Local test vacancy</h1><button>Apply on company website</button>'})
  expect((await progression(page,target,packet,session,()=>{})).state).toBe('External application')
})

test('an ambiguous post-click result remains unconfirmed and verification gates block preparation',async({page})=>{
  const url='https://jobs.ashbyhq.com/fixture/7a3d9986-a88a-49f4-b363-8da21b893e30/application'
  const target=applicationTarget(url)
  await mockPortal(page,url,'<h1>Local test vacancy</h1><button>Submit Application</button>')
  const before=await waitForForm(page)
  expect((await submissionResult(page,target,before,'submit',{timeout:250})).state).toBe('Unconfirmed')
  await page.evaluate(()=>{document.querySelector('main').textContent='Verify that you are human'})
  expect((await progression(page,target,packet,{},()=>{})).state).toBe('Blocked')
})
