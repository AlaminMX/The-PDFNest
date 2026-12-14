import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useAcademicProfile } from "@/hooks/useAcademicProfile";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";

function StudentCatalog() {
  const { user } = useAuth();
  const profile = useAcademicProfile(user?.id);
  if (profile.isError) {
    return (
      <div className="grid min-h-screen place-content-center gap-3 p-6 text-center">
        <p role="alert">Couldn’t check your student status.</p>
        <Button onClick={() => void profile.refetch()}>Try again</Button>
      </div>
    );
  }
  if (!profile.data) return <LoadingState message="Checking student access…" />;
  if (profile.data.is_student !== true) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

export function StudentCatalogRoute() {
  return <ProtectedRoute><StudentCatalog /></ProtectedRoute>;
}
