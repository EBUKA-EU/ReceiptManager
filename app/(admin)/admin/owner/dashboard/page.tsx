// /admin/owner/dashboard — redirects to /owner/dashboard (canonical owner entry point).
import { redirect } from 'next/navigation';

export default function OwnerDashboardRedirectPage() {
  redirect('/owner/dashboard');
}
