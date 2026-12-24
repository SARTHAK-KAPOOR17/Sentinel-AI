import { Link } from 'react-router-dom';

const sections = [
  {
    title: 'What Sentinel AI stores',
    points: [
      'Your name and email address. If you sign in with Google or GitHub, also your account number there and the link to your profile picture.',
      'If you sign up with a password: a scrambled version of it that cannot be turned back into your password.',
      'For each server you add: its name, role, environment, hostname and operating system, and its readings, such as CPU, memory, disk and network use.',
      'Technical logs of requests to this site, including IP addresses, to keep it running and safe.'
    ]
  },
  {
    title: 'What it gets from Google and GitHub',
    points: [
      'Only your name, email address, profile picture and account number, to create your account and sign you in.',
      'It cannot see your password, your emails, your files or your private code.'
    ]
  },
  {
    title: 'How it is used',
    points: [
      'Only to sign you in and to show you your own servers. Other users cannot see them.',
      'It is not sold, used for ads or shared with anyone. There are no ads and no tracking tools on this site.',
      'It is kept on the server that runs this site, which is rented from Microsoft Azure.'
    ]
  },
  {
    title: 'Cookies',
    points: ['Signing in stores a sign-in key in your browser. It works for up to 7 days and is removed when you sign out. Nothing follows you to other websites.']
  },
  {
    title: 'How long it is kept',
    points: [
      'Readings are deleted after 30 days. If you remove a server, its readings are deleted right away.',
      'Your account stays until you ask for it to be deleted.'
    ]
  }
];

export default function Privacy() {
  return (
    <main className="min-h-screen bg-[#060b18] px-6 py-12 text-slate-300">
      <article className="mx-auto max-w-2xl space-y-8 leading-7">
        <header>
          <Link to="/" className="text-sm font-medium text-cyan-300 transition hover:text-cyan-100">Back to Sentinel AI</Link>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-white">Privacy</h1>
          <p className="mt-3">What this site knows about you, and what happens with it. Last changed on 24 December 2026.</p>
        </header>
        {sections.map(({ title, points }) => (
          <section key={title}>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-cyan-400">
              {points.map((point) => <li key={point}>{point}</li>)}
            </ul>
          </section>
        ))}
        <section>
          <h2 className="text-lg font-semibold text-white">Questions, or deleting your account</h2>
          <p className="mt-3">
            <a href="https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/issues" className="font-medium text-cyan-300 transition hover:text-cyan-100">Open an issue on GitHub</a>
            . Issues are public, so leave out your email address and other personal details.
          </p>
        </section>
      </article>
    </main>
  );
}
