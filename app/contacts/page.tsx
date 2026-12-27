import { redirect } from "next/navigation";

type PageProps = { searchParams: Promise<{ message?: string; error?: string }> };

export default async function ContactsRoute({ searchParams }: PageProps) {
  const query = await searchParams;
  const params = new URLSearchParams();
  if (query.message) params.set("message", query.message);
  if (query.error) params.set("error", query.error);
  const suffix = params.size ? "?" + params.toString() : "";
  redirect("/castle/locations/BASEMENT_CONNECTION_CHAMBER" + suffix);
}
