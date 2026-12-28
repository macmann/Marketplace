import Preview from "./preview";
import "../../admin/app-studio/studio.css";
export const metadata = {
  title: "Store preview",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default function Page() {
  return <Preview />;
}
