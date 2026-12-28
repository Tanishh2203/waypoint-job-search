// This function is also evaluated inside the browser. Keep its dependencies within it.
export function inspectPage(){
  const visible=e=>e && !e.closest('[hidden],[inert],[aria-hidden=true]') && (e.offsetWidth || e.offsetHeight || e.getClientRects().length) && getComputedStyle(e).visibility!=='hidden'
  const trim=v=>String(v||'').trim().replace(/\s+/g,' ').slice(0,300)
  const titled=e=>{
    const labels=[...(e.labels||[])].map(el=>el.innerText).join(' ')
    const referred=(e.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.innerText||'').join(' ')
    return trim(e.getAttribute('aria-label')||labels||referred)
  }
  const describing=e=>{
    const group=e.closest('fieldset')
    return trim(group?.querySelector('legend')?.innerText || (group && titled(group)) || titled(e.closest('[role=radiogroup],[role=group]')||e))
  }
  const selector='input,textarea,select,[role=combobox],[role=checkbox],[role=radio]'
  const candidates=[...document.querySelectorAll(selector)]
  const fields=candidates.flatMap((e,index)=>{
    const type=e.getAttribute('role')||e.type||e.tagName.toLowerCase()
    if(e.disabled || e.getAttribute('aria-disabled')==='true' || type==='hidden' || ['button','submit','reset','image'].includes(type)) return []
    if(!visible(e) && (type!=='file' || !visible(e.parentElement))) return []
    if(e.closest('header,footer,nav,[role=banner],[role=contentinfo]')) return []
    const context=e.closest('[data-automation-id^=formField],fieldset,[role=radiogroup],[role=group]')
    const label=titled(e) || trim(context?.querySelector('label,legend')?.innerText)
    const value=type==='file'?(e.files?.[0]?.name||''):String(e.value||'').slice(0,4500)
    const checked=Boolean(e.checked || e.getAttribute('aria-checked')==='true')
    const required=Boolean(e.required || e.getAttribute('aria-required')==='true' || context?.getAttribute('aria-required')==='true' || /\*\s*$/.test(label) || ['valueMissing','typeMismatch'].some(k=>e.validity?.[k]))
    const button=type==='combobox' && !['INPUT','SELECT'].includes(e.tagName)
    const selectedText=button?trim(e.innerText):''
    return [{index,tag:e.tagName,type,id:e.id,name:e.name||'',label,group:describing(e),context:trim(context?.getAttribute('data-automation-id')),autocomplete:e.getAttribute('autocomplete')||'',
      required,editable:!e.readOnly,invalid:!!e.validity && !e.validity.valid,checked,value,selectedText,
      nativeOptions:e.tagName==='SELECT'?[...e.options].filter(o=>o.value&&!o.disabled).map(o=>({label:trim(o.textContent),value:o.value})):[]}]
  })
  const main=document.querySelector('main,[role=main]')||document.body
  const dialog=[...document.querySelectorAll('[role=dialog],dialog[open]')].find(visible)
  const error=[...main.querySelectorAll('[role=alert],[data-automation-id=errorMessage]')].filter(visible).map(e=>trim(e.innerText)).filter(x=>/required|invalid|error|try again|could not/i.test(x)).slice(0,5)
  const body=(dialog||main).innerText?.slice(0,14000)||''
  const headings=[...(dialog||main).querySelectorAll('h1,h2,h3,[role=heading]')].filter(visible).map(e=>trim(e.innerText)).slice(0,35)
  const signIn=fields.some(f=>f.type==='password' || /^one-time-code$/i.test(f.autocomplete) || /^(?:verification code|otp|one time password)\*?$/i.test(f.label))
  const challenge=[...document.querySelectorAll('iframe')].some(e=>visible(e) && /challenge|captcha|hcaptcha|turnstile/i.test(e.title||e.src||'')) ||
    /verify (?:that )?you (?:are human|are a human)|checking your browser|enter (?:the )?(?:security code|captcha)|access denied|too many requests|this request was blocked/i.test(body)
  const step=[...document.querySelectorAll('[aria-current=step],[data-automation-id=progressBarActiveStep]')].find(visible)
  return {fields,body,headings,errors:error,signIn,challenge,step:trim(step?.innerText),dialog:!!dialog}
}
export const fieldsSelector='input,textarea,select,[role=combobox],[role=checkbox],[role=radio]'
const normalized=value=>String(value||'').toLowerCase().replace(/\*/g,'').replace(/[^a-z0-9]+/g,' ').trim()
export function splitName(name){
  const [first,...tail]=String(name||'').trim().split(/\s+/)
  return {first,last:tail.join(' ')}
}
const identity=/^(full name|first name|given name|last name|family name|surname|email(?: address)?|phone(?: number)?|mobile(?: number)?|city|current city|address line 1|address line 2|postal code|zip code|country|state|current company|current employer|linkedin(?: url| profile)?|github(?: url| profile)?|portfolio(?: url)?|personal website|other website links|resume(?: cv)?|resume or cv|cv)$/
const sensitive=/\b(race|ethnicity|religion|disability|gender|sex|veteran|pronouns|birth|demographic|sexual orientation|social security|aadhaar|passport number|consent|certify|certification|acknowledg|agree|privacy|terms|keep my data|contact me about future)\b/i
export function explicitAnswer(field,answers){
  const label=normalized(field.group || field.label)
  if(!label || sensitive.test(label))return ''
  return answers.find(a=>normalized(a.label)===label && ['You','Remembered','Profile'].includes(a.origin) && a.value)?.value || ''
}
export function knownValue(field,profile,answers){
  const label=normalized(field.label)
  const key=normalized(field.id+' '+field.name+' '+field.context)
  const {first,last}=splitName(profile.name)
  const tokens=String(field.autocomplete).split(' ')
  const token=tokens.at(-1)
  const address={ 'address-line1':profile.address1,'address-line2':profile.address2,'address-level2':profile.city,'address-level1':profile.region,'postal-code':profile.postalCode,'country-name':profile.country,country:profile.country }
  if(sensitive.test(label+' '+field.group))return ''
  const links=String(profile.links||'').split(/[,\n\s]+/).filter(link=>/^https:\/\//i.test(link))
  const linkedin=links.find(link=>/^https:\/\/(?:[a-z]+\.)?linkedin\.com\//i.test(link))
  const github=links.find(link=>/^https:\/\/(?:www\.)?github\.com\//i.test(link))
  const website=links.find(link=>link!==linkedin && link!==github)
  const catalog={
    'full name':profile.name,'first name':first,'given name':first,'last name':last,'family name':last,surname:last,
    email:profile.email,'email address':profile.email,phone:profile.phone,'phone number':profile.phone,mobile:profile.phone,'mobile number':profile.phone,city:profile.city,'current city':profile.city,
    'address line 1':profile.address1,'address line 2':profile.address2,'postal code':profile.postalCode,'zip code':profile.postalCode,country:profile.country,state:profile.region,
    'current company':profile.company,'current employer':profile.company,linkedin,'linkedin url':linkedin,'linkedin profile':linkedin,github,'github url':github,'github profile':github,
    portfolio:website,'portfolio url':website,'personal website':website,'other website links':website
  }
  if(label==='name' && /systemfield name/.test(key))return profile.name
  if(token==='name')return profile.name
  if(token==='given-name')return first
  if(token==='family-name')return last
  if(token==='email')return profile.email
  if(token==='tel' || token==='tel-national')return profile.phone
  if(token && Object.hasOwn(address,token))return address[token]||''
  if(identity.test(label))return catalog[label]||''
  if(!label && /systemfield email/.test(key))return profile.email
  if(!label && /systemfield name/.test(key))return profile.name
  const approved=explicitAnswer(field,answers)
  if(approved)return approved
  if(/^(?:current job title|current title|current designation)$/.test(label))return profile.title||''
  if(/^(?:(?:total |professional )?years of (?:professional )?experience|(?:total |professional )?experience in years)$/.test(label))return profile.experience||''
  if(/^(?:notice period|current notice period)$/.test(label))return profile.notice||''
  return ''
}
export function resumeField(field){
  return field.type==='file' && /^(resume|cv|resume cv|resume or cv|upload resume|upload your resume|upload resume cv|upload your resume cv|resume upload)$/.test(normalized(field.label)) || field.type==='file' && ['_systemfield_resume','resume'].includes(field.id)
}
export function unreadRequired(form,{hasResume=false}={}){
  const questions=[]
  for(const f of form.fields){
    if(!f.required || ['password','hidden'].includes(f.type))continue
    if(f.type==='file' && resumeField(f) && (hasResume || f.value))continue
    if(f.type==='radio' && form.fields.some(other=>other.type==='radio' && other.name && other.name===f.name && other.checked))continue
    if(f.type==='checkbox' || f.type==='radio'){
      if(f.checked)continue
    } else if((f.value && !f.invalid) || (f.selectedText && !/^(select one|select|choose|please select|search)$/i.test(f.selectedText)))continue
    questions.push(f.group||f.label||f.context||'Required employer field')
  }
  return [...new Set(questions)].slice(0,16)
}
export function formVersion(form){
  return JSON.stringify({ step:form.step,head:form.headings.slice(0,5),fields:form.fields.map(f=>[f.id,f.name,f.label,f.group,f.value,f.checked,f.selectedText]), errors:form.errors, signIn:form.signIn, challenge:form.challenge })
}
