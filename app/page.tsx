import type { Metadata } from "next";
import { Landing } from "@/components/home/landing";

export const metadata: Metadata = {
  title: { absolute: "SEMRMS · Secure medical records" },
  description: "Patients, appointments, vitals and lab results in one secure workspace.",
};

export default function Home() {
  return <Landing />;
}
