const permittedKeys=new Set(['Enter','Tab','Shift+Tab','Backspace','Delete','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Control+a','Control+Backspace','Home','End','PageDown','PageUp'])
const busy=new WeakSet()

async function activePage(root){
  const candidates=root.context().pages()
  for(const page of [...candidates].reverse()){
    if(page.isClosed())continue
    let opener=await page.opener()
    while(opener){
      if(opener===root)return page
      opener=await opener.opener()
    }
  }
  return root
}

export async function remoteBrowserFrame(root){
  const page=await activePage(root)
  const viewport=page.viewportSize()
  const screenshot=await page.screenshot({type:'jpeg',quality:65,timeout:5000})
  let address=''
  try{const url=new URL(page.url());address=url.origin+url.pathname}catch{}
  return {image:screenshot.toString('base64'),width:viewport?.width||1280,height:viewport?.height||800,address}
}

export async function remoteBrowserInput(root,input){
  if(busy.has(root))throw Error('Wait for the current browser action to finish.')
  busy.add(root)
  try{
    const page=await activePage(root)
    const size=page.viewportSize()||{width:1280,height:800}
    if(input.type==='click'){
      const {x,y}=input
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=size.width||y>=size.height)throw Error('Click inside the remote browser.')
      await page.mouse.click(x,y)
    }else if(input.type==='text'){
      if(typeof input.text!=='string'||!input.text||input.text.length>2000)throw Error('Enter text up to 2,000 characters.')
      await page.keyboard.insertText(input.text)
    }else if(input.type==='key'){
      if(!permittedKeys.has(input.key))throw Error('Unsupported browser key.')
      await page.keyboard.press(input.key)
    }else if(input.type==='scroll'){
      if(!Number.isFinite(input.delta))throw Error('Invalid scroll amount.')
      await page.mouse.move(size.width/2,size.height/2)
      await page.mouse.wheel(0,Math.max(-1000,Math.min(1000,input.delta)))
    }else if(input.type==='back')await page.goBack({waitUntil:'domcontentloaded',timeout:12000}).catch(()=>{})
    else throw Error('Unsupported browser action.')
    return {ok:true}
  }finally{busy.delete(root)}
}
