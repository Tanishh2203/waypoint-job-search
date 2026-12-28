// How the job boards with an account are connected:
//   profile-links  the page only links to the boards
//   waypoint       the online Waypoint with its Helper, or a browser window of Waypoint's own
//   helper         Waypoint on one computer, with the Helper in the same Chrome
export const boardMode=process.env.WAYPOINT_BOARD_MODE||'helper'
export const localHelper=process.env.WAYPOINT_CLOUD!=='1'&&boardMode==='helper'
