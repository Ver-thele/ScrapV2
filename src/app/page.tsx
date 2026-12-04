import { redirect } from "next/navigation";

/** SPEC §10: / → /saved (첫 화면 = 저장함) */
export default function Home() {
  redirect("/saved");
}
