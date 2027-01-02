import { ProjectDataProvider } from './lib/ProjectDataProvider';
import { Routes, Route } from 'react-router-dom';
import { InboxProvider } from './lib/InboxProvider';
import { PeopleProvider } from './lib/PeopleProvider';
import { InboxNotice } from './components/InboxNotice';
import { NavBar } from './components/NavBar';
import { Home } from './pages/Home';
import { Inbox } from './pages/Inbox';
import { InboxReview } from './pages/InboxReview';
import { ProjectView } from './pages/ProjectView';
import { Join } from './pages/Join';
import { People } from './pages/People';
import { NotFound } from './pages/NotFound';
import { ProtectedRoute } from './auth/ProtectedRoute';

export default function App() {
  return (
    <ProjectDataProvider>
      <InboxProvider>
      <PeopleProvider>
      <div className="flex min-h-full flex-col">
        <NavBar />
        <main className="flex-1">
          <Routes>
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Home />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects/:slug"
              element={
                <ProtectedRoute>
                  <ProjectView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inbox"
              element={
                <ProtectedRoute>
                  <Inbox />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inbox/:id"
              element={
                <ProtectedRoute>
                  <InboxReview />
                </ProtectedRoute>
              }
            />
            <Route
              path="/people"
              element={
                <ProtectedRoute>
                  <People />
                </ProtectedRoute>
              }
            />
            {/* Without the gate: it says what the link is for before signing in. */}
            <Route path="/join/:token" element={<Join />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <InboxNotice />
      </div>
      </PeopleProvider>
      </InboxProvider>
    </ProjectDataProvider>
  );
}
