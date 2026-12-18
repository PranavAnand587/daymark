import { redirect } from "next/navigation";

// The calendar is home. Middleware has already sent anyone who isn't the owner to /login.
export default function Home() {
  redirect("/calendar");
}
