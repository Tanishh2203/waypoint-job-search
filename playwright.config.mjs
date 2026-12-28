import { defineConfig, devices } from '@playwright/test'
// Specs also import server modules directly. Never let one open the owner's
// local workspace or a configured cloud database.
process.env.WAYPOINT_DB=':memory:'
delete process.env.DATABASE_URL
process.env.WAYPOINT_BOARD_MODE??='profile-links'
// Nor load the owner's local language model. Nothing listens on this port, so
// the server uses its built-in rules and gives the same result on every machine.
process.env.WAYPOINT_MODEL_URL='http://127.0.0.1:9/v1'
// Background tasks refresh live company boards after a minute, which would mix
// real jobs into a test's workspace partway through a run.
// tests/parallel.mjs gives each shard its own port, Vite cache and results.
const port=Number(process.env.WAYPOINT_TEST_PORT)||4327
export default defineConfig({
  testDir:'./tests',workers:1,timeout:55000,
  ...(process.env.WAYPOINT_TEST_IGNORE?{testIgnore:'**/'+process.env.WAYPOINT_TEST_IGNORE+'*.spec.mjs'}:{}),
  use:{ ...devices['Desktop Chrome'],channel:'chrome',baseURL:'http://127.0.0.1:'+port },
  webServer:{command:'PORT='+port+' WAYPOINT_BACKGROUND_TASKS=0 WAYPOINT_HOURLY_LISTS=0 WAYPOINT_DISABLE_HMR=1 WAYPOINT_DB=:memory: node server/index.mjs --dev',url:'http://127.0.0.1:'+port+'/api/health',reuseExistingServer:false}
})
