import { test, expect } from '@playwright/test'
import { boardFeeds } from '../extension/board-feeds.js'

test('background board feeds cover profile recommendations and AI role searches',()=>{
  expect(boardFeeds.naukri).toEqual(['https://www.naukri.com/mnjuser/recommendedjobs'])
  expect(boardFeeds.instahyre).toEqual(['https://www.instahyre.com/candidate/opportunities/'])
  for(const id of ['foundit','hirist','iimjobs']){
    expect(boardFeeds[id].length).toBeGreaterThan(1)
    expect(boardFeeds[id].some(url=>/generative-ai/i.test(url))).toBe(true)
    expect(boardFeeds[id].some(url=>/machine-learning/i.test(url))).toBe(true)
    expect(boardFeeds[id].some(url=>/agentic-ai/i.test(url))).toBe(true)
  }
})
