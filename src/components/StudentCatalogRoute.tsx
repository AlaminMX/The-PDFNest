import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useAcademicProfile } from "@/hooks/useAcademicProfile";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";

function StudentCatalog() {
  const { user } = useAuth();
  const profile = useAcademicProfile(user?.id);
  if (profile.hasCatalogAccess) return <Outlet />;
  if (profile.isError || profile.roles.isError) {
    return (
      <div className="grid min-h-screen place-content-center gap-3 p-6 text-center">
        <p role="alert">Couldn’t check your student status.</p>
        <Button onClick={() => { void profile.refetch(); void profile.roles.refetch(); }}>Try again</Button>
      </div>
    );
  }
  if (!profile.data || !profile.roles.data) return <LoadingState message="Checking AFIT access…" />;
  return <Navigate to="/dashboard" replace />;
}

export function StudentCatalogRoute() {
  return <ProtectedRoute><StudentCatalog /></ProtectedRoute>;
}
