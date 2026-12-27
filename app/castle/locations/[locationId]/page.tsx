import type { ReactNode } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { canEnterLocation, loadMemberContext } from "@/lib/world/server-access";
import { createMemberChamberLocation, getWorldLocation } from "@/lib/world/locations";
import { getGalleryCorridor } from "@/lib/world/galleries";
import { RoomSceneCanvas } from "@/components/world/RoomSceneCanvas";
import { AnnouncementHallPanel } from "@/components/world/AnnouncementHallPanel";
import { CommunityHallPanel } from "@/components/world/CommunityHallPanel";
import { DecreeChamberPanel } from "@/components/world/DecreeChamberPanel";
import { ImperialChamberPanel } from "@/components/world/ImperialChamberPanel";
import { RoyalRegistryPanel } from "@/components/world/RoyalRegistryPanel";
import { ProfileChamberPanel } from "@/components/world/ProfileChamberPanel";
import { PersonalArchivePanel } from "@/components/world/PersonalArchivePanel";
import { PersonalCollectionsPanel } from "@/components/world/PersonalCollectionsPanel";
import { PersonalChroniclePanel } from "@/components/world/PersonalChroniclePanel";
import { PreferencesPanel } from "@/components/world/PreferencesPanel";
import { SecurityChamberPanel } from "@/components/world/SecurityChamberPanel";
import { RealmControlPanel } from "@/components/world/RealmControlPanel";
import { UserRegistryOfficePanel } from "@/components/world/UserRegistryOfficePanel";
import { NobilityOfficePanel } from "@/components/world/NobilityOfficePanel";
import { ChamberOfficePanel } from "@/components/world/ChamberOfficePanel";
import { CommunityOfficePanel } from "@/components/world/CommunityOfficePanel";
import { BroadcastOfficePanel } from "@/components/world/BroadcastOfficePanel";
import { OracleOfficePanel } from "@/components/world/OracleOfficePanel";
import { StatisticsOfficePanel } from "@/components/world/StatisticsOfficePanel";
import { SecurityOfficePanel } from "@/components/world/SecurityOfficePanel";
import { SystemAtelierPanel } from "@/components/world/SystemAtelierPanel";
import { GalleryOfficePanel } from "@/components/world/GalleryOfficePanel";
import { OracleChamberPanel } from "@/components/world/OracleChamberPanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { ResidentGuidePanel } from "@/components/world/ResidentGuidePanel";
import { AmbientAudioDock } from "@/components/world/AmbientAudioDock";
import { WORLD_LOCATIONS } from "@/lib/world/locations";
import { canEnterStaticLocation } from "@/lib/world/server-access";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ locationId: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
};

const GALLERY_SLUGS: Record<string, string> = {
  SECOND_GALLERY_OTM: "otm",
  SECOND_GALLERY_OTN: "otn",
  SECOND_GALLERY_CLEAVE: "cleave",
  SECOND_GALLERY_TAPE: "tape",
  SECOND_GALLERY_STUFF: "stuff",
  SECOND_GALLERY_MIX: "mix",
  SECOND_GALLERY_HANDGAG: "handgag",
  SECOND_GALLERY_BLINDFOLD: "blindfold",
  SECOND_GALLERY_OTHER: "other",
  SECOND_GALLERY_HALL_OF_FAME: "hall-of-fame",
};

export default async function CastleLocationPage({ params, searchParams }: PageProps) {
  const [{ locationId }, query] = await Promise.all([params, searchParams]);
  const { supabase, memberId, profile } = await requireActiveMember();
  const location = getWorldLocation(locationId) ??
    (locationId.startsWith("MEMBER_CHAMBER:") ? createMemberChamberLocation(locationId.slice("MEMBER_CHAMBER:".length)) : undefined);
  if (!location) notFound();
  const member = await loadMemberContext(supabase, memberId);
  if (!member || !member.accountActive) redirect("/realm?error=account-restricted");
  if (!(await canEnterLocation(supabase, member, locationId))) notFound();

  if (locationId === "BASEMENT_CONNECTION_CHAMBER") redirect("/contacts");
  if (locationId === "FIRST_ORACLE_CHAMBER" || locationId === "FIRST_ORACLE_ARCHIVE") {
    const oracle = await OracleChamberPanel({ supabase, memberId, locationId, message: query.message, error: query.error });
    return (
      <main className="castle-shell room-page">
        <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Resident"} active="oracle" />
        <div className="castle-room-breadcrumb"><Link href="/workspace">← Castle floor directory</Link><span>FIRST FLOOR</span></div>
        <div className="castle-room-content">{oracle}</div>
      </main>
    );
  }
  if (GALLERY_SLUGS[locationId]) redirect(`/gallery/${GALLERY_SLUGS[locationId]}`);

  const gallery = getGalleryCorridor(locationId);
  const title = gallery?.name ?? location.name;
  const floorLabel = location.floor === "BASEMENT" ? "BASEMENT" : location.floor;
  const common = { supabase, message: query.message, error: query.error };
  let panel: ReactNode = (
    <section className="castle-room-description">
      <p className="eyebrow">{floorLabel} FLOOR · REGISTERED CHAMBER</p>
      <h2>{location.name}</h2>
      <p>This room is part of the castle&apos;s permanent architectural registry.</p>
    </section>
  );

  switch (locationId) {
    case "BASEMENT_CHAMBER_OF_SOULS":
      panel = await ProfileChamberPanel({ supabase, memberId, titleDisplay: member.titleDisplay, ...common });
      break;
    case "BASEMENT_PERSONAL_ARCHIVE":
      panel = await PersonalArchivePanel({ supabase, memberId });
      break;
    case "BASEMENT_COLLECTION_CHAMBER":
      panel = await PersonalCollectionsPanel({ supabase, memberId, ...common });
      break;
    case "BASEMENT_CHRONICLE_ROOM":
      panel = await PersonalChroniclePanel({ supabase, memberId, ...common });
      break;
    case "BASEMENT_PREFERENCE_ROOM":
      panel = <PreferencesPanel navigationMode={member.navigationMode} transitionMode={member.transitionMode} reducedMotion={member.reducedMotion} ambientAudioEnabled={member.ambientAudioEnabled} masterVolume={member.masterVolume} colorContrast={member.colorContrast} textScale={member.textScale} message={query.message} error={query.error} />;
      break;
    case "BASEMENT_SECURITY_CHAMBER":
      panel = await SecurityChamberPanel({ supabase, ...common });
      break;
    case "FIRST_COMMONS_CHAMBERS":
    case "FIRST_BARON_CHAMBERS":
    case "FIRST_VISCOUNT_CHAMBERS":
    case "FIRST_COUNT_CHAMBERS":
    case "SECOND_MARQUIS_CHAMBERS":
    case "SECOND_DUCAL_CHAMBERS":
    case "SECOND_ROYAL_CHAMBERS":
      panel = (
        <section className="noble-chamber-panel">
          <p className="eyebrow">{floorLabel} FLOOR · RESIDENTIAL NOBILITY</p>
          <h2>{location.name}</h2>
          <p>This chamber wing is reserved for its configured title tier. Your verified title is <strong>{member.titleDisplay}</strong>. Entry is granted by rank policy only; it does not grant administrative permissions, sovereign authority or ownership of another member&apos;s private chamber.</p>
          <span>RANK AND TITLE ARE SEPARATE FROM ADMINISTRATIVE AUTHORITY</span>
        </section>
      );
      break;
    case "FIRST_GRAND_HALL":
      panel = <><AnnouncementHallPanel supabase={supabase} /><RoyalRegistryPanel supabase={supabase} /></>;
      break;
    case "FIRST_GUEST_HALL":
    case "FIRST_ANNOUNCEMENT_HALL":
    case "FIRST_ENVOY_WALKWAY":
    case "FIRST_ENVOY_NOTICE_ROOM":
      panel = <AnnouncementHallPanel supabase={supabase} />;
      break;
    case "FIRST_ENVOY_RECEPTION":
    case "FIRST_ROYAL_REGISTRY":
      panel = <RoyalRegistryPanel supabase={supabase} />;
      break;
    case "FIRST_COMMUNITY_HALL":
      panel = await CommunityHallPanel({ supabase, memberId, locationId, ...common });
      break;
    case "THIRD_IMPERIAL_SANCTUM":
    case "THIRD_IMPERIAL_CHAMBER":
    case "THIRD_IMPERIAL_COUNCIL":
    case "THIRD_EMPRESS_CHAMBER":
      panel = <ImperialChamberPanel supabase={supabase} memberTitle={member.titleDisplay} sovereign={member.sovereign} locationId={locationId} />;
      break;
    case "THIRD_DECREES":
      panel = await DecreeChamberPanel({ supabase, sovereign: member.sovereign, ...common });
      break;
    case "THIRD_REALM_CONTROL":
    case "THIRD_REALM_CONTROL_CONSOLE":
      panel = await RealmControlPanel({ supabase, sovereign: member.sovereign, ...common });
      break;
    case "THIRD_USER_REGISTRY":
      panel = <UserRegistryOfficePanel supabase={supabase} />;
      break;
    case "THIRD_NOBILITY_OFFICE":
    case "THIRD_NOBILITY_CAPACITY_ROOM":
    case "THIRD_NOBILITY_APPOINTMENT_ROOM":
      panel = await NobilityOfficePanel({ supabase, ...common });
      break;
    case "THIRD_CHAMBER_OFFICE":
      panel = await ChamberOfficePanel({ supabase, ...common });
      break;
    case "THIRD_GALLERY_OFFICE":
      panel = await GalleryOfficePanel({ supabase, ...common });
      break;
    case "THIRD_ORACLE_OFFICE":
      panel = await OracleOfficePanel({ supabase, ...common });
      break;
    case "THIRD_COMMUNITY_OFFICE":
      panel = await CommunityOfficePanel({ supabase, ...common });
      break;
    case "THIRD_BROADCAST_OFFICE":
      panel = await BroadcastOfficePanel({ supabase, ...common });
      break;
    case "THIRD_STATISTICS_OFFICE":
    case "THIRD_AUDIT_ARCHIVE":
      panel = <StatisticsOfficePanel supabase={supabase} />;
      break;
    case "THIRD_SECURITY_OFFICE":
    case "THIRD_MODERATION_REVIEW_ROOM":
      panel = await SecurityOfficePanel({ supabase, ...common });
      break;
    case "THIRD_SYSTEM_ATELIER":
    case "THIRD_ATMOSPHERE_CONTROL":
      panel = await SystemAtelierPanel({ supabase, ...common });
      break;
  }

  if (locationId.startsWith("MEMBER_CHAMBER:")) {
    panel = (
      <>
        {await ProfileChamberPanel({ supabase, memberId, titleDisplay: member.titleDisplay, ...common })}
        {await PersonalArchivePanel({ supabase, memberId })}
      </>
    );
  }

  const accessibleDestinations = WORLD_LOCATIONS
    .filter((destination) => canEnterStaticLocation(member, destination.id))
    .map((destination) => destination.name);
  const residentGuide = await ResidentGuidePanel({ supabase, locationId, memberTitle: member.titleDisplay, accessibleDestinations });

  return (
    <main className="castle-shell room-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Resident"} active="landing" />
      <div className="castle-room-breadcrumb"><Link href="/workspace">← Castle floor directory</Link><span>{floorLabel} FLOOR</span></div>
      <RoomSceneCanvas roomName={title} floor={floorLabel} description={location.floor === "SECOND" ? "A permanent gallery and noble corridor within the castle." : "A registered chamber within the living Gothic castle."} navigationMode={member.navigationMode} reducedMotion={member.reducedMotion} lightingProfile={member.lightingProfile} galleryPrimaryAccent={gallery?.primaryAccent} gallerySecondaryAccent={gallery?.secondaryAccent} isHallOfFame={gallery?.prestige === "HIGHEST"} weatherProfile={member.weatherProfile} timeOfDay={member.timeOfDay} fogDensity={member.fogDensity} />
      <div className="castle-room-content">{panel}{residentGuide}</div>
      <AmbientAudioDock enabled={member.ambientAudioEnabled && member.globalAudioEnabled} initialVolume={member.masterVolume} initialLevels={member.ambienceLevels} />
      <nav className="castle-room-nearby" aria-label="Castle destinations">
        <Link href="/workspace">Castle floor directory ↗</Link>
        <Link href="/castle/locations/BASEMENT_CHAMBER_OF_SOULS">Chamber of Souls ↗</Link>
        <Link href="/castle/locations/FIRST_GRAND_HALL">Grand Hall ↗</Link>
        <Link href="/castle/locations/FIRST_COMMUNITY_HALL">Community Hall ↗</Link>
        <Link href="/gallery">Gallery Wing ↗</Link>
      </nav>
    </main>
  );
}
