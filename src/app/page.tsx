import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Check, Clock3, Flag, Inbox } from "lucide-react";
import { auth } from "../../auth";
import { GoogleSignInButton } from "@/components/google-sign-in";
import { PriorityIcon } from "@/components/task/priority-icon";
import { APP_NAME } from "@/lib/config";

const features = [
  { icon: Inbox, title: "Capture first, sort later", body: "Press Q from anywhere. Tasks wait in your inbox until you decide where they belong." },
  { icon: Flag, title: "Deadlines that mean something", body: "Hard deadlines can’t move. Soft ones are targets. Daymark keeps the difference visible." },
  { icon: CalendarDays, title: "Your calendar, alongside", body: "Drag tasks onto your week next to your Google Calendar events. Daymark reads them and never changes them." },
];

/** A static picture of the Today view that plays a short, one-time animation. Hidden from assistive tech. */
function TodayPreview() {
  return <div className="lp-frame lp-rise" style={{ "--d": "140ms" } as React.CSSProperties} aria-hidden="true">
    <div className="lp-card">
      <div className="lp-card-head"><strong>Today</strong><span>3 due</span></div>
      <p className="lp-label">Due today</p>
      <div className="lp-row lp-rise" style={{ "--d": "320ms" } as React.CSSProperties}>
        <span className="lp-check"><span className="lp-check-fill"><Check size={12} strokeWidth={2.6} /></span></span>
        <span className="lp-title lp-done-title"><span className="lp-strike">Send the lease agreement</span></span>
        <span className="lp-deadline"><Flag size={12} fill="currentColor" />Today</span><PriorityIcon priority="high" />
      </div>
      <div className="lp-row lp-rise" style={{ "--d": "380ms" } as React.CSSProperties}>
        <span className="lp-check" /><span className="lp-title">Draft homepage copy</span>
        <span className="lp-deadline is-soft"><Flag size={12} />Today</span><PriorityIcon priority="medium" />
      </div>
      <div className="lp-row lp-rise" style={{ "--d": "440ms" } as React.CSSProperties}>
        <span className="lp-check" /><span className="lp-title">Book dentist appointment</span>
        <span className="lp-deadline"><Flag size={12} fill="currentColor" />Fri</span>
      </div>
      <p className="lp-label">Scheduled</p>
      <div className="lp-timeline">
        {["9 AM", "10 AM", "11 AM", "12 PM"].map((hour) => <div className="lp-hour" key={hour}><span>{hour}</span></div>)}
        <div className="lp-event lp-google" style={{ top: 0, height: 28 }}><span>Team standup</span></div>
        <div className="lp-event lp-block lp-block-new" style={{ top: 36, height: 62 }}><Clock3 size={11} /><span>Draft homepage copy</span></div>
        <div className="lp-event lp-google" style={{ top: 108, height: 36 }}><span>Lunch with Sam</span></div>
      </div>
    </div>
  </div>;
}

export default async function Home() {
  if (await auth()) redirect("/today");
  return <div className="landing">
    <header className="landing-nav">
      <span className="landing-brand"><Image src="/icons/daymark-192.png" alt="" width={22} height={22} />{APP_NAME}</span>
      <Link className="landing-signin" href="/login">Sign in</Link>
    </header>
    <main>
      <section className="landing-hero">
        <div className="landing-copy">
          <h1 className="landing-title lp-rise">Plan the day you actually have.</h1>
          <p className="landing-lede lp-rise" style={{ "--d": "60ms" } as React.CSSProperties}>Capture everything, give work real deadlines, and block time for it next to your Google Calendar.</p>
          <div className="lp-rise" style={{ "--d": "120ms" } as React.CSSProperties}>
            <GoogleSignInButton />
            <p className="landing-fineprint">Sign in with Google to start. Your tasks are private to your account.</p>
          </div>
        </div>
        <TodayPreview />
      </section>
      <section className="landing-features" aria-label="What Daymark does">
        {features.map(({ icon: Icon, title, body }) => <div className="landing-feature" key={title}>
          <Icon size={18} aria-hidden="true" /><h2>{title}</h2><p>{body}</p>
        </div>)}
      </section>
    </main>
    <footer className="landing-footer"><span>{APP_NAME}</span><span>Reads your Google Calendar. Never writes to it.</span></footer>
  </div>;
}
