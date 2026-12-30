import { Browse, type Props } from "@/app/shop/browse";
export const dynamic = "force-dynamic";
export default function Page(props: Props) {
  return Browse(props, "shop".endsWith("s"));
}

import { discoveryMetadata } from "@/app/shop/browse";
export const generateMetadata = (props: Props) =>
  discoveryMetadata(props, false);
