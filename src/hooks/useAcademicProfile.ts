import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useAcademicProfile(userId: string | undefined) {
  const profile = useQuery({
    queryKey: ["academic-profile", userId],
    enabled: !!userId,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("profiles")
        .select("is_student, department_id, level")
        .eq("id", userId!).abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });
  const roles = useQuery({
    queryKey: ["academic-catalog-roles", userId],
    enabled: !!userId,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("user_roles").select("role")
        .eq("user_id", userId!).in("role", ["admin", "rep"]).abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });
  const isStudent = profile.data?.is_student === true || !!profile.data?.department_id;
  const isStaff = roles.data?.some(({ role }) => role === "admin" || role === "rep") ?? false;
  return { ...profile, isStudent, isStaff, roles, hasCatalogAccess: isStudent || isStaff };
}

export type AcademicProfile = NonNullable<ReturnType<typeof useAcademicProfile>["data"]>;
