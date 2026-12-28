import { redirect } from "next/navigation";
import { requireActiveMember } from "@/lib/workspace/member";

export default async function HomePage() {
  await requireActiveMember();
  redirect("/workspace");
}
