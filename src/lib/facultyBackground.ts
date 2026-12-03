interface FacultyBackground {
  name: string;
  background_image_url?: string | null;
}

const refreshedCovers = {
  "ground and communication engineering": {
    path: "/faculty-backgrounds/ground-communication-engineering.webp",
    previousUrl: "https://xanbbjxvxktiupefvkha.supabase.co/storage/v1/object/public/avatars/tile-assets/faculty/bcbb3b44-c994-4cf2-9fab-d89b28a42390.png",
  },
  sciences: {
    path: "/faculty-backgrounds/sciences.webp",
    previousUrl: "https://xanbbjxvxktiupefvkha.supabase.co/storage/v1/object/public/avatars/tile-assets/faculty/2f95388f-eab9-41e1-8d15-77ff9ef7958a.jpg",
  },
} as const;

function getDefaultFacultyBackground(name: string) {
  const faculty = name.toLowerCase();
  if (/\bcomputing\b/.test(faculty)) return "/faculty-backgrounds/computing.webp";
  if (/\bengineering\b/.test(faculty)) return "/faculty-backgrounds/engineering.webp";
  if (/\bsocial\b/.test(faculty) && /\bmanagement\b/.test(faculty)) {
    return "/faculty-backgrounds/social-management.webp";
  }
  return undefined;
}

export function getFacultyBackground(faculty: FacultyBackground) {
  const name = faculty.name.trim().toLowerCase().replace(/^faculty of\s+/, "").replace(/\s+/g, " ");
  const configuredUrl = faculty.background_image_url?.trim();
  const refreshedCover = refreshedCovers[name as keyof typeof refreshedCovers];

  // Replace the retired cover while respecting later uploads and explicit removals.
  if (refreshedCover && (configuredUrl == null || configuredUrl === refreshedCover.previousUrl)) {
    return refreshedCover.path;
  }

  return configuredUrl == null ? getDefaultFacultyBackground(name) : configuredUrl || undefined;
}
