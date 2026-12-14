import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lagosToday } from "@/lib/adminIntelligence";

export function useAdminActiveUsers(enabled: boolean, department = "", level = "") {
  return useQuery({
    queryKey: ["admin-active-users", lagosToday(), department, level],
    enabled,
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc("admin_active_user_windows", {
        p_department: department || null,
        p_level: level ? Number(level) : null,
      }).abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });
}
