import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy policy: Rupantar" };

// Draft for closed testing. Have it reviewed before production launch.
export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="18 November 2026">
      <p>Rupantar turns your videos into written content. This page explains what we collect, why, and how to delete it.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Your Google account name and email address, to sign you in.</li>
        <li>Your language and writing-style choices.</li>
        <li>Videos, audio and links you add, the transcripts we make from them, and the content we write for you.</li>
        <li>Usage counts (videos and minutes used) and your plan, to apply plan limits.</li>
        <li>Crash reports and basic app analytics, to fix problems.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to run Rupantar for you: transcribing your audio, writing your content, and showing your projects. We don&rsquo;t sell your data or use your videos for advertising.</p>
      <h2>Services that process your data</h2>
      <p>Supabase (accounts, database and file storage), Vercel (hosting), Sarvam AI (speech to text), Anthropic (writing the content) and Google Play (payments). Each processes data only to provide its service to us.</p>
      <h2>Deleting your data</h2>
      <p>In the app, go to Profile, then &ldquo;Delete account and all projects&rdquo;. This removes your account, projects, transcripts and uploaded files.</p>
      <h2>Contact</h2>
      <p>Questions about privacy: write to the developer contact email listed on Rupantar&rsquo;s Google Play page.</p>
    </LegalPage>
  );
}
