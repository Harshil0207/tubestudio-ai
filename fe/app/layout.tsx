import type { ReactNode } from "react";
import "@fontsource-variable/geist/wght.css";
import Registry from "../components/Registry";
export const metadata = {
  title: "TubeStudio AI • Creator workspace",
  description: "Your YouTube channel and production workspace.",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Registry>{children}</Registry>
      </body>
    </html>
  );
}
