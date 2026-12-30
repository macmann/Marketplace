import { cookies } from "next/headers";
import { currentUser } from "../auth";
import { hash } from "../orders/service";
import { owner } from "./checkout";
export const secure = process.env.COOKIE_SECURE !== "false";
export const cookie = secure ? "__Host-market_guest" : "market_guest";
export async function principals() {
  const user = await currentUser(),
    token = (await cookies()).get(cookie)?.value;
  const list: string[] = [];
  if (user) list.push(owner({ user: user.id, guest: "" }));
  if (token && /^[\w-]{43}$/.test(token))
    list.push(owner({ guest: hash(token) }));
  return list;
}
