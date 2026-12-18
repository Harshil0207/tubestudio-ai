import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Workspace from "./Workspace";
import type { Profile } from "./api";
export default async function Protected({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  const access = jar.get("ts_access")?.value;
  const refresh = jar.has("ts_refresh");
  let user: Profile | null = null;
  if (access) {
    const result = await fetch(
      (process.env.API_ORIGIN || "http://127.0.0.1:4000") + "/api/v1/auth/me",
      { cache: "no-store", headers: { cookie: "ts_access=" + access } }
    );
    if (result.ok) user = await result.json();
    else if (result.status !== 401)
      throw new Error("Account service unavailable");
  }
  if (!user && !refresh) redirect("/login");
  return <Workspace profile={user}>{children}</Workspace>;
}
