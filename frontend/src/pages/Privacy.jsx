import { Link } from 'react-router';
import { SOURCE_URL } from '../api.js';
import { linkClass } from '../components/Button.jsx';
import Card from '../components/Card.jsx';

const SECTIONS = [
  {
    title: 'What is stored',
    points: [
      'Your name and email address. If you sign in with Google or GitHub, also your account number there and the link to your profile picture.',
      'If you have a password: a scrambled version of it that cannot be turned back into your password.',
      'For each server you add: its name, role, environment, hostname and operating system, its readings, such as CPU, memory, disk and network use, and its alerts.',
      'Technical logs of requests to this site, including IP addresses, to keep it running and safe.'
    ]
  },
  {
    title: 'What comes from Google and GitHub',
    points: [
      'Only your name, email address, profile picture and account number, to create your account and sign you in.',
      'Sentinel cannot see your password there, your emails, your files or your private code.'
    ]
  },
  {
    title: 'How it is used',
    points: [
      'To sign you in, to show you your own servers, and to email you when one of them needs attention. Other users cannot see your servers.',
      'You can switch these emails off on your account page. There are no others, except those you ask for, such as a new password.',
      'Nothing is sold, used for ads or given to anyone else. There are no ads and no tracking on this site.',
      'It is kept on the server that runs this site, which is rented from Microsoft Azure.'
    ]
  },
  {
    title: 'Cookies',
    points: ['Signing in sets one cookie that keeps you signed in. It works for up to 7 days after your last visit, and is removed when you sign out. Nothing follows you to other websites.']
  },
  {
    title: 'How long it is kept',
    points: [
      'Readings are deleted after 30 days, and alerts after a year. When you delete a server, all of its data is deleted at once.',
      'Your account stays until you delete it. You can do that yourself on your account page, and everything in it goes with it.',
      'In case something breaks, all data is saved every night, and these copies are kept for two weeks. After that, what you deleted is gone from them too.'
    ]
  }
];

export default function Privacy() {
  return (
    <Card isWide title="Privacy" text="What this site knows about you, and what happens with it. Last changed on 25 December 2026.">
      {SECTIONS.map(({ title, points }) => (
        <section key={title}>
          <h2 className="text-xl font-semibold">{title}</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-200 marker:text-cyan-300">
            {points.map((point) => <li key={point}>{point}</li>)}
          </ul>
        </section>
      ))}
      <section>
        <h2 className="text-xl font-semibold">Questions</h2>
        <p className="mt-2 text-slate-200">
          <a href={`${SOURCE_URL}/issues`} className={linkClass}>Open an issue on GitHub</a>. Issues are public, so leave out your email address and other personal details.
        </p>
      </section>
      <p className="text-center"><Link to="/" className={linkClass}>Back to the start</Link></p>
    </Card>
  );
}
