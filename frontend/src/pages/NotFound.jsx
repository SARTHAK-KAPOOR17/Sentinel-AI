import { Link } from 'react-router';
import { buttonClass } from '../components/Button.jsx';
import Card from '../components/Card.jsx';

export default function NotFound() {
  return (
    <Card title="There is no page here" text="The address may be mistyped, or the page was removed.">
      <Link to="/" className={buttonClass('bright')}>Go to the start</Link>
    </Card>
  );
}
