import { ProjectDataProvider } from './lib/ProjectDataProvider';
import { Routes, Route } from 'react-router-dom';
import { InboxProvider } from './lib/InboxProvider';
import { InboxNotice } from './components/InboxNotice';
import { NavBar } from './components/NavBar';
import { Home } from './pages/Home';
import { Inbox } from './pages/Inbox';
import { InboxReview } from './pages/InboxReview';
import { ProjectView } from './pages/ProjectView';
import { NotFound } from './pages/NotFound';
import { ProtectedRoute } from './auth/ProtectedRoute';

export default function App() {
  return (
    <ProjectDataProvider>
      <InboxProvider>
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
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <InboxNotice />
      </div>
      </InboxProvider>
    </ProjectDataProvider>
  );
}
