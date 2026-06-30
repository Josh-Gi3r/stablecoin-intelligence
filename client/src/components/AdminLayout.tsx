import React from 'react';
import { Link } from 'wouter';
import Header from './Header';
import { useAuth } from '@/_core/hooks/useAuth';
import { usePrivyAuth } from '@/lib/privy';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const { user, loading } = useAuth();
  const privy = usePrivyAuth();

  // Not signed in — prompt the Privy login modal instead of bouncing to the
  // retired Manus OAuth flow.
  if (privy.ready && !privy.authenticated) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="container mx-auto px-4 py-16 text-center">
          <h1 className="text-2xl font-semibold mb-2">Admin sign in</h1>
          <p className="text-sm text-gray-600 mb-6">Sign in to access the admin area.</p>
          <button
            onClick={() => privy.login()}
            className="px-4 py-2 text-sm font-medium bg-black text-white rounded hover:bg-gray-800"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  // Signed in — wait for the server to resolve identity + role.
  if (!privy.ready || loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-sm text-gray-600">Checking access…</p>
      </div>
    );
  }

  // Signed in but not an admin — hard-stop. The server enforces the same check
  // via adminProcedure; this just stops the UI pretending to work.
  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="container mx-auto px-4 py-16 text-center">
          <h1 className="text-2xl font-semibold mb-2">Admin access required</h1>
          <p className="text-sm text-gray-600 mb-6">
            You're signed in{user?.email ? <> as <span className="font-mono">{user.email}</span></> : ''},
            but this page is restricted to administrators.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link href="/">
              <a className="text-sm underline">Return to the site</a>
            </Link>
            <button onClick={() => privy.logout()} className="text-sm underline">
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <div className="container mx-auto px-4 py-8">
        <div className="mb-6">
          <nav className="flex gap-4 border-b border-gray-200 pb-4">
            <Link href="/admin/articles">
              <a className="px-4 py-2 text-sm font-medium hover:bg-gray-100 rounded">
                Articles
              </a>
            </Link>
            <Link href="/">
              <a className="px-4 py-2 text-sm font-medium hover:bg-gray-100 rounded">
                Back to Site
              </a>
            </Link>
          </nav>
        </div>

        <main>{children}</main>
      </div>
    </div>
  );
};

export default AdminLayout;
