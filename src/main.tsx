import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import '@fontsource-variable/bitter';
import '@fontsource-variable/instrument-sans';
import './styles/base.css';
import './styles/pages.css';
import { SessionProvider } from './lib/session';
import Layout from './components/Layout';
import Landing from './pages/Landing';

const page = <T,>(f: () => Promise<T>, name: keyof T) => lazy(() => f().then((m) => ({ default: m[name] as React.ComponentType })));
const Auth = lazy(() => import('./pages/Auth'));
const About = lazy(() => import('./pages/About'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Home = lazy(() => import('./pages/Home'));
const Directory = lazy(() => import('./pages/Directory'));
const Person = lazy(() => import('./pages/Person'));
const Profile = lazy(() => import('./pages/Profile'));
const Events = page(() => import('./pages/Events'), 'Events');
const EventPage = page(() => import('./pages/Events'), 'EventPage');
const Jobs = page(() => import('./pages/Jobs'), 'Jobs');
const JobPage = page(() => import('./pages/Jobs'), 'JobPage');
const JobEdit = page(() => import('./pages/Jobs'), 'JobEdit');
const Mentorship = lazy(() => import('./pages/Mentorship'));
const Inbox = page(() => import('./pages/Messages'), 'Inbox');
const Thread = page(() => import('./pages/Messages'), 'Thread');
const Notifications = page(() => import('./pages/Account'), 'Notifications');
const Account = page(() => import('./pages/Account'), 'Account');
const AdminOverview = page(() => import('./pages/Admin'), 'AdminOverview');
const AdminReview = page(() => import('./pages/Admin'), 'AdminReview');
const AdminAudit = page(() => import('./pages/Admin'), 'AdminAudit');
const AdminPeople = page(() => import('./pages/AdminPeople'), 'AdminPeople');
const AdminRecord = page(() => import('./pages/AdminPeople'), 'AdminRecord');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Landing />} />
            <Route path="about" element={<About />} />
            <Route path="login" element={<Auth mode="login" />} />
            <Route path="signup" element={<Auth mode="signup" />} />
            <Route path="forgot" element={<Auth mode="forgot" />} />
            <Route path="reset/:token" element={<Auth mode="reset" />} />
            <Route path="home" element={<Home />} />
            <Route path="directory" element={<Directory />} />
            <Route path="people/:id" element={<Person />} />
            <Route path="profile" element={<Profile />} />
            <Route path="events" element={<Events />} />
            <Route path="events/:id" element={<EventPage />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="jobs/new" element={<JobEdit />} />
            <Route path="jobs/:id" element={<JobPage />} />
            <Route path="jobs/:id/edit" element={<JobEdit />} />
            <Route path="mentorship" element={<Mentorship />} />
            <Route path="messages" element={<Inbox />} />
            <Route path="messages/:id" element={<Thread />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="account" element={<Account />} />
            <Route path="admin" element={<AdminOverview />} />
            <Route path="admin/review" element={<AdminReview />} />
            <Route path="admin/people" element={<AdminPeople />} />
            <Route path="admin/people/new" element={<AdminRecord />} />
            <Route path="admin/people/:id" element={<AdminRecord />} />
            <Route path="admin/audit" element={<AdminAudit />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
