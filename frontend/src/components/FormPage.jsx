import Page from './Page.jsx';

// A page that asks for one thing only.
export default function FormPage({ children, ...page }) {
  return <Page {...page}><div className="max-w-md space-y-5">{children}</div></Page>;
}
