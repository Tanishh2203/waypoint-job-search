import { expect,test } from '@playwright/test'
import { isBoardConnected } from '../src/board-status.js'

test('cloud Chrome-profile links only count when the installed Helper has the matching local token',()=>{
  const linked={id:'naukri',status:'connected',connectionMode:'chrome-profile'}
  expect(isBoardConnected(linked,{cloud:true,installed:false,links:{naukri:true}})).toBe(false)
  expect(isBoardConnected(linked,{cloud:true,installed:true,links:{naukri:false}})).toBe(false)
  expect(isBoardConnected(linked,{cloud:true,installed:true,links:{naukri:true}})).toBe(true)
  expect(isBoardConnected({...linked,connectionMode:'waypoint'},{cloud:true,installed:false,links:{}})).toBe(true)
})
