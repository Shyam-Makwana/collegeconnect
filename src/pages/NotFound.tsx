import { Link } from 'react-router';
import { Empty } from '../components/ui';

export default function NotFound() {
  return (
    <div className="wrap page">
      <h1 className="sr-only">Page not found</h1>
      <Empty icon="compass" title="This page is not on the campus map" text="The link may be old, or the page moved.">
        <Link to="/" className="btn btn-primary">Go to the home page</Link>
      </Empty>
    </div>
  );
}
