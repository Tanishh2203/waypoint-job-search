import { AsyncLocalStorage } from 'node:async_hooks'

// The hosted engine has no language model, but the owner's computer does. When
// a page offers it with `localModel`, the engine answers with the question for
// the model instead of a result. The page asks the model through the Helper and
// sends the same request again with `modelAnswer`. That way the prompts and the
// checks on every answer stay in one place.
const visitor=new AsyncLocalStorage()
class NeedsModel extends Error {
  constructor(request){super('This needs the model on your computer.');this.request=request}
}
export const withVisitorModel=(body,action)=>visitor.run({
  offered:body?.localModel===true,
  answer:typeof body?.modelAnswer?.content==='string'?{content:body.modelAnswer.content.slice(0,24000),model:String(body.modelAnswer.model||'Local model').slice(0,60)}:null
},action)
export const neededModel=error=>error instanceof NeedsModel?error.request:null
export function visitorAnswer(){return visitor.getStore()?.answer||null}
export function askVisitor(request){if(visitor.getStore()?.offered)throw new NeedsModel(request)}
