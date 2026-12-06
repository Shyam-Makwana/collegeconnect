import { Link } from 'react-router';
import { PageHead } from '../components/ui';

export default function About() {
  return (
    <div className="wrap page narrow prose">
      <PageHead title="How CollegeConnect works" sub="An alumni network for Alder Bay College, a small college that does not exist." />
      <h2>Who is here</h2>
      <p><strong>Students</strong> join right away. They can search alumni, go to events, apply to jobs and ask an alumnus to mentor them.</p>
      <p><strong>Graduates</strong> sign up too, but the alumni office checks each one against the class records before the profile shows in the directory. Until then you can fill in your career history.</p>
      <p><strong>The alumni office</strong> approves sign ups, keeps records up to date, runs events and can export the directory as a spreadsheet.</p>
      <h2>Mentoring</h2>
      <p>Alumni choose whether they are open to mentoring. A student can have up to 3 requests waiting at once. When an alumnus says yes, the two of them talk in messages. Either side can end the mentorship later.</p>
      <h2>Events</h2>
      <p>Every event has a room size. When it is full, new people join a waitlist. If someone drops out, the first person waiting gets the spot and a note about it.</p>
      <h2>Privacy</h2>
      <p>Only signed in, approved members can see the directory. Email addresses are never shown to other members; people talk through messages. Students are visible to alumni and staff, not to other students.</p>
      <h2>The demo</h2>
      <p>Everyone in the demo is made up. Pick a role on the <Link to="/#try">home page</Link> to look around. Demo data resets every night, and demo accounts never see real members.</p>
    </div>
  );
}
