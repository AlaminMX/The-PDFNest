import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useAcademicProfile(userId: string | undefined) {
  return useQuery({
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
}

export type AcademicProfile = NonNullable<ReturnType<typeof useAcademicProfile>["data"]>;
