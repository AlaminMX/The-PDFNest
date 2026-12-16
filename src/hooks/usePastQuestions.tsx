import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getAuthenticatedStorageSource } from "@/lib/privateStoragePreview";

export interface PastQuestion {
  id: string;
  pq_course_id: string;
  uploaded_by: string;
  uploaded_by_display: string;
  file_path: string;
  title: string;
  file_size: number;
  material_type: string;
  level: number | null;
  views: number;
  created_at: string | null;
}

export function usePastQuestions(pqCourseId?: string) {
  const query = useQuery({
    queryKey: ["past-question-files", pqCourseId],
    enabled: !!pqCourseId,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("past_questions")
        .select("*").eq("pq_course_id", pqCourseId!)
        .order("created_at", { ascending: false }).abortSignal(signal);
      if (error) throw error;
      return data as PastQuestion[];
    },
  });

  const incrementViews = async (questionId: string) => {
    try {
      const { data } = await supabase
        .from("past_questions" as any)
        .select("views")
        .eq("id", questionId)
        .single();
      if (data) {
        await supabase
          .from("past_questions" as any)
          .update({ views: ((data as any).views || 0) + 1 })
          .eq("id", questionId);
      }
    } catch {}
  };

  const getAuthenticatedFileSource = async (filePath: string) => {
    try {
      return await getAuthenticatedStorageSource("school_pdfs", filePath);
    } catch { return null; }
  };

  return {
    questions: query.data ?? [],
    loading: query.isLoading,
    error: query.isError,
    refresh: query.refetch,
    incrementViews,
    getAuthenticatedFileSource,
  };
}
