// What happens with the data of the people who use this Waypoint. Anybody can
// open this page, also before signing in.
import React,{useEffect,useState} from 'react'
import { googleSetup } from './hosted'
import { Mark } from './ui'

export function Privacy(){
  const [contact,setContact]=useState('')
  useEffect(()=>{googleSetup().then(setup=>setContact(setup.contact||'')).catch(()=>{})},[])
  return <main className="privacy"><a className="brand" href="/" aria-label="Waypoint home"><Mark size={34}/><span>Waypoint</span></a>
    <h1>How your data is handled</h1>
    <p className="lead">Waypoint is a small personal project that helps people find and apply to jobs. It has no advertising, does not track you, and does not sell or share your data.</p>
    <section><h2>What Waypoint keeps</h2><ul>
      <li>From Google: your e-mail address, and the number that Google uses for your account. Waypoint does not get your password, contacts or mail.</li>
      <li>What you add yourself: your profile, your resume, the jobs you save, your applications, answers and notes.</li>
      <li>If you connect a job board: the jobs it shows you, and which ones you applied to there. Your password for that board stays in your browser.</li>
      <li>In your browser: your sign-in and a few settings. There are no cookies for advertising or statistics.</li></ul></section>
    <section><h2>Where it is</h2><p>Your data is on one server at Amazon Web Services in Mumbai, India. The website itself is delivered by Vercel. Both see your internet address when you open Waypoint, as every website does.</p></section>
    <section><h2>Who can see it</h2><p>Other people who use Waypoint cannot see your data. The person who runs Waypoint looks after the server, so they could technically open the database. They do so only to repair a problem.</p></section>
    <section><h2>What leaves Waypoint</h2><ul>
      <li>When you apply, your answers and your resume go to that employer or job board. This happens only after you press the button for it.</li>
      <li>To find jobs, Waypoint asks public job lists. Some of them get the job titles that you want as search words, never your name or your e-mail address.</li></ul></section>
    <section><h2>Take it with you, or delete it</h2><p>Under Account you can delete your account, and download a copy of your data before you do. Deleting removes your data from Waypoint at once. The daily copies that protect against a broken server are erased after eight days at the latest.</p></section>
    <section><h2>Questions</h2><p>{contact?<>Write to <a href={'mailto:'+contact}>{contact}</a>.</>:'Write to the person who gave you the address of this website.'}</p></section>
    <p><a className="button" href="/">Back to Waypoint</a></p>
  </main>
}
