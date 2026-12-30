import { Browse, type Props } from "@/app/shop/browse";
export const dynamic = "force-dynamic";
export default function Page(props: Props) {
  return Browse(props, "shops".endsWith("s"));
}
