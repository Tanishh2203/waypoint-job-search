const make=(rows,extra)=>rows.map(([type,slug,company])=>({type,slug,company,id:type.toLowerCase()+':'+slug,enabled:true,...extra}))
const everyJob=make([
  ['Ashby','sarvam','Sarvam'],
  ['Greenhouse','sumologic','Sumo Logic'],['Greenhouse','pubmatic','PubMatic'],['Greenhouse','rubrik','Rubrik'],
  ['Greenhouse','okta','Okta'],['Greenhouse','twilio','Twilio'],['Greenhouse','elastic','Elastic'],
  ['Greenhouse','fivetran','Fivetran'],['Greenhouse','inmobi','InMobi'],['Greenhouse','cognite','Cognite'],
  ['Lever','meesho','Meesho'],['Lever','paytm','Paytm'],['Lever','mindtickle','Mindtickle'],
  ['Amazon','machine-learning','Amazon'],['CareerPage','capgemini','Capgemini'],['CareerPage','ey','EY'],['Workable','capgemini-insurance','Capgemini']
])
// Added in December 2026 after counting their openings in India. Waypoint keeps
// only the roles you look for from these, so the list stays small.
const yourRoles=make([
  ['Himalayas','india','Himalayas'],['WeWorkRemotely','remote-jobs','We Work Remotely'],['RemoteOK','remote-jobs','Remote OK'],['Jobicy','remote-jobs','Jobicy'],
  ['RealWork','remote-jobs','Real Work From Anywhere'],['HackerNews','who-is-hiring','Hacker News'],
  ['SmartRecruiters','NielsenIQ','NielsenIQ'],['SmartRecruiters','Nagarro1','Nagarro'],['SmartRecruiters','Experian','Experian'],['SmartRecruiters','Sutherland','Sutherland'],
  ['SmartRecruiters','Swiggy','Swiggy'],['SmartRecruiters','BoschGroup','Bosch'],['SmartRecruiters','WesternDigital','Western Digital'],
  ['Greenhouse','sigmoid','Sigmoid'],['Greenhouse','smartsheet','Smartsheet'],['Greenhouse','anthropic','Anthropic'],['Greenhouse','zscaler','Zscaler'],['Greenhouse','nice','NICE'],
  ['Greenhouse','celonis','Celonis'],['Greenhouse','hackerrank','HackerRank'],['Greenhouse','glance','Glance'],['Greenhouse','gitlab','GitLab'],['Greenhouse','mongodb','MongoDB'],
  ['Greenhouse','gleanwork','Glean'],['Greenhouse','togetherai','Together AI'],['Greenhouse','starburst','Starburst'],['Greenhouse','netskope','Netskope'],
  ['Greenhouse','razorpaysoftwareprivatelimited','Razorpay'],['Greenhouse','highradius','HighRadius'],['Greenhouse','observeai','Observe.AI'],['Greenhouse','truefoundry','TrueFoundry'],
  ['Greenhouse','groww','Groww'],['Greenhouse','turing','Turing'],['Greenhouse','scaleai','Scale AI'],
  ['Lever','levelai','Level AI'],['Lever','zeta','Zeta'],['Lever','jumpcloud','JumpCloud'],['Lever','egen','Egen'],['Lever','cred','CRED'],
  ['Ashby','bolna','Bolna'],['Ashby','signoz','SigNoz'],['Ashby','ema','Ema'],['Ashby','lyzr','Lyzr'],['Ashby','atlan','Atlan'],['Ashby','openai','OpenAI'],['Ashby','smallest','Smallest AI'],
  ['Ashby','gigaml','Giga'],['Ashby','firstwork','Firstwork'],['Ashby','elevenlabs','ElevenLabs'],['Ashby','harvey','Harvey'],['Ashby','anyscale','Anyscale'],['Ashby','airwallex','Airwallex'],['Ashby','notion','Notion']
],{focused:true})
export const newDefaultBoards=[...everyJob,...yourRoles]
