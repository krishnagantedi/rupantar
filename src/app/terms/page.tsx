import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms: Rupantar" };

// Draft for closed testing. Have it reviewed before production launch.
export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="23 November 2026">
      <p>By using Rupantar you agree to these terms.</p>
      <h2>Your content</h2>
      <p>You keep all rights to the videos you add and the content Rupantar writes for you. Only add videos you own or have permission to use.</p>
      <h2>Testing period</h2>
      <p>Rupantar is in testing. Features may change, and the service may sometimes be unavailable.</p>
      <h2>Plans and payments</h2>
      <p>Paid plans renew monthly through Google Play until you cancel. Cancelling stops the next renewal; you keep your plan until the end of the period you paid for.</p>
      <h2>YouTube</h2>
      <p>
        Rupantar uses YouTube API Services to import your own videos and post Shorts to your channel when you ask it to. By connecting YouTube you agree to be bound by the{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>. See our privacy policy for what we access and how to disconnect.
      </p>
      <h2>Fair use</h2>
      <p>Don&rsquo;t use Rupantar for unlawful content or to break other services&rsquo; rules.</p>
    </LegalPage>
  );
}
