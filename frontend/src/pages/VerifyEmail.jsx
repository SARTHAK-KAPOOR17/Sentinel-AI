import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import * as api from '../api.js';
import { buttonClass } from '../components/Button.jsx';
import Loading from '../components/Loading.jsx';
import Page from '../components/Page.jsx';
import { queryClient } from '../queries.js';

export default function VerifyEmail() {
  const secret = useLocation().hash.slice(1);
  const { error, isPending } = useQuery({
    queryKey: ['verify', secret],
    queryFn: async () => {
      await api.verifyEmail(secret);
      await queryClient.invalidateQueries({ queryKey: ['user'] });
      return true;
    },
    // A link works only once.
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false
  });
  if (isPending) return <Loading />;
  if (error) return <Page title="This link does not work." text={`${error.message} You can send yourself a new one on your account page.`} actions={<Link to="/account" className={buttonClass('primary')}>Open your account</Link>} />;
  return (
    <Page
      title="Your email address is confirmed."
      text="From now on, you get an email when one of your servers needs attention."
      actions={<Link to="/dashboard" className={buttonClass('primary')}>See your servers</Link>}
    />
  );
}
