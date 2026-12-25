import { Link } from 'react-router';
import { buttonClass } from '../components/Button.jsx';
import Page from '../components/Page.jsx';

export default function NotFound({ title = 'There is no page here.', text = 'The address may be mistyped, or the page was removed.' }) {
  return <Page title={title} text={text} actions={<Link to="/" className={buttonClass('primary')}>Go to the start</Link>} />;
}
