import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Volunteer() {
  redirect(await getViewer() ? "/account#helper" : "/signup?next=/account%23helper");
}
