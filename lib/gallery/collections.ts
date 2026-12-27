export interface GalleryCollection {
  id: string;
  name: string;
  primaryAccent: string;
  secondaryAccent: string;
  prestige: "STANDARD" | "HIGHEST";
}

export const GALLERY_COLLECTIONS: readonly GalleryCollection[] = [
  { id: "SECOND_GALLERY_OTM", name: "OTM", primaryAccent: "#7A1C24", secondaryAccent: "#FF4D5E", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_OTN", name: "OTN", primaryAccent: "#1E2952", secondaryAccent: "#6C8CFF", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_CLEAVE", name: "CLEAVE", primaryAccent: "#7C3F11", secondaryAccent: "#F59E0B", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_TAPE", name: "TAPE", primaryAccent: "#374151", secondaryAccent: "#EAB308", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_STUFF", name: "STUFF", primaryAccent: "#14532D", secondaryAccent: "#34D399", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_MIX", name: "MIX", primaryAccent: "#4C1D95", secondaryAccent: "#C084FC", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_HANDGAG", name: "HANDGAG", primaryAccent: "#1F171A", secondaryAccent: "#E11D48", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_BLINDFOLD", name: "BLINDFOLD", primaryAccent: "#0F172A", secondaryAccent: "#FBBF24", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_OTHER", name: "OTHER", primaryAccent: "#134E4A", secondaryAccent: "#2DD4BF", prestige: "STANDARD" },
  { id: "SECOND_GALLERY_HALL_OF_FAME", name: "HALL OF FAME", primaryAccent: "#78350F", secondaryAccent: "#FDE047", prestige: "HIGHEST" },
] as const;

if (GALLERY_COLLECTIONS.length !== 10) {
  throw new Error("The Gallery must contain exactly ten corridors.");
}

export function getGalleryCollection(id: string): GalleryCollection | undefined {
  return GALLERY_COLLECTIONS.find((corridor) => corridor.id === id);
}
