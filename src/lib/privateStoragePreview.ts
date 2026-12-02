import { supabase } from "@/integrations/supabase/client";

export interface AuthenticatedStorageSource {
  url: string;
  headers: Record<string, string>;
}

export function revokeStorageObjectUrl(url: string | null | undefined) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}

export async function getAuthenticatedStorageSource(
  bucket: string,
  path: string,
): Promise<AuthenticatedStorageSource> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;

  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!baseUrl || !apiKey) throw new Error("File access is not configured.");

  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return {
    url: `${baseUrl}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}`,
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${session?.access_token ?? apiKey}`,
    },
  };
}