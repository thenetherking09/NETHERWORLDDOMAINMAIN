import type { Metadata } from "next";
import Link from "next/link";
import { requireActiveMember } from "@/lib/workspace/member";
import { loadMemberContext, canEnterStaticLocation } from "@/lib/world/server-access";
import { WORLD_LOCATIONS, type CastleFloor } from "@/lib/world/locations";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "The Castle | Netherworld Domain" };

const FLOORS: { code: CastleFloor; title: string; subtitle: string }[] = [
  { code: "BASEMENT", title: "The Basement", subtitle: "Chamber of Souls · Private identity and personal records" },
  { code: "FIRST", title: "The First Floor", subtitle: "Grand Hall · Oracle · Envoy Walkway · Community" },
  { code: "SECOND", title: "The Second Floor", subtitle: "Gallery Wing · Upper Nobility" },
  { code: "THIRD", title: "The Third Floor", subtitle: "Imperial Sanctum · Authorized Administration" },
];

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

function destination(id: string) {
  if (id === "BASEMENT_CONNECTION_CHAMBER") return "/castle/locations/BASEMENT_CONNECTION_CHAMBER";
  if (id === "FIRST_ORACLE_CHAMBER" || id === "FIRST_ORACLE_WALKWAY") return "/castle/locations/FIRST_ORACLE_CHAMBER";
  if (GALLERY_SLUGS[id]) return `/gallery/${GALLERY_SLUGS[id]}`;
  return `/castle/locations/${id}`;
}

export default async function WorkspacePage() {
  const { supabase, memberId, profile } = await requireActiveMember();
  const member = await loadMemberContext(supabase, memberId);
  if (!member || !member.accountActive) return null;
  const { data: activeLocations } = await supabase.from("world_locations").select("location_id").eq("is_active", true);
  const activeLocationIds = new Set((activeLocations ?? []).map((item) => item.location_id));

  const doorsByFloor = FLOORS.map((floor) => ({
    ...floor,
    doors: WORLD_LOCATIONS.filter((location) =>
      location.floor === floor.code &&
      activeLocationIds.has(location.id) &&
      canEnterStaticLocation(member, location.id)
    ),
  }));

  return (
    <main className="castle-shell castle-directory-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Resident"} active="landing" />
      <section className="castle-directory-hero">
        <p className="eyebrow">NETHERWORLD CASTLE · THE RESIDENTIAL DOMAIN</p>
        <h1>The Castle.</h1>
        <p>The castle is the world. Choose a floor and enter a room available to your signet. Restricted doors remain sealed unless your title or explicit permissions allow entry.</p>
        <div className="castle-resident-insignia">
          <span>RESIDENT</span><strong>{member.titleDisplay}</strong><small>{member.signet ?? "SIGNET VERIFIED"}</small>
        </div>
        <Link className="castle-personal-chamber-entry" href={"/castle/locations/MEMBER_CHAMBER:" + memberId}>
          <span>BASEMENT · PRIVATE RESIDENCE</span>
          <strong>Enter Your Personal Chamber ↗</strong>
          <small>Owner-only chamber access. Your title and chamber appearance remain separate.</small>
        </Link>
      </section>
      <nav className="castle-floor-navigation" aria-label="Castle floors">
        {FLOORS.map((floor) => <a key={floor.code} href={`#floor-${floor.code.toLowerCase()}`}>{floor.title}</a>)}
      </nav>
      <div className="castle-floor-stack">
        {doorsByFloor.map((floor) => (
          <section className={`castle-floor castle-floor-${floor.code.toLowerCase()}`} id={`floor-${floor.code.toLowerCase()}`} key={floor.code}>
            <div className="castle-floor-heading">
              <div><p className="eyebrow">{floor.code} · CASTLE LEVEL</p><h2>{floor.title}</h2><p>{floor.subtitle}</p></div>
              <span>{floor.doors.length} OPEN DOORS</span>
            </div>
            <div className="castle-door-grid">
              {floor.doors.map((door) => (
                <Link className={`castle-door-card castle-door-${door.kind}`} href={destination(door.id)} key={door.id}>
                  <span>{door.kind.toUpperCase()} · {door.access.replace("_", " ")}</span>
                  <strong>{door.name}</strong>
                  <small>Enter chamber ↗</small>
                </Link>
              ))}
              {!floor.doors.length ? <p className="castle-floor-sealed">No rooms are available to this signet on this floor.</p> : null}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
