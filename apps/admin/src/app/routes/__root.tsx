import { useErrorTrackingUser } from '@/hooks/useErrorTrackingUser';
import { createRootRoute, Outlet } from '@tanstack/react-router';

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  useErrorTrackingUser();

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <Outlet />
    </div>
  );
}
