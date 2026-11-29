import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy policy: Rupantar" };

// Draft for closed testing. Have it reviewed before production launch.
export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="23 November 2026">
      <p>Rupantar turns your videos into written content. This page explains what we collect, why, and how to delete it.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Your Google account name and email address, to sign you in.</li>
        <li>Your language and writing-style choices.</li>
        <li>Videos, audio and links you add, the transcripts we make from them, and the content we write for you.</li>
        <li>If you record or upload a voice sample, the sample, to read your scripts in your voice.</li>
        <li>Usage counts (videos and minutes used) and your plan, to apply plan limits.</li>
        <li>Crash reports and basic app analytics, to fix problems.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to run Rupantar for you: transcribing your audio, writing your content, and showing your projects. We don&rsquo;t sell your data or use your videos for advertising.</p>
      <h2>YouTube</h2>
      <p>
        Rupantar uses YouTube API Services. Connecting your YouTube channel is optional. If you connect it, Rupantar can:
      </p>
      <ul>
        <li>read your channel&rsquo;s name and picture, to show which channel is connected;</li>
        <li>list the videos you have uploaded and read their captions, only when you choose a video to turn into content;</li>
        <li>upload a Short to your channel, only when you tap Post or schedule a post, with the title, description and time you approve;</li>
        <li>show the Shorts on your channel with whether each is public, private or scheduled, and change a scheduled time, cancel a schedule or delete a Short, only when you tap that action under On YouTube.</li>
      </ul>
      <p>
        We store the access token Google gives us, encrypted, so we can do these things for you, plus the captions of videos you import, as your project&rsquo;s transcript. We don&rsquo;t read your
        comments, analytics, subscribers or any other channel data, and we never share YouTube data with anyone else or use it for advertising.
      </p>
      <p>
        You can disconnect YouTube at any time in Rupantar under Profile. That deletes the stored token and revokes our access. You can also remove Rupantar&rsquo;s access in your
        Google Account security settings at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>. Deleting your account deletes imported captions with
        your projects.
      </p>
      <p>
        By connecting YouTube you also agree to the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>, and Google&rsquo;s handling of your data is covered by the{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.
      </p>
      <h2>Services that process your data</h2>
      <p>
        Supabase (accounts, database and file storage), Vercel (hosting and video storage), Sarvam AI (speech to text and voices), Anthropic (writing the content), Google Gemini
        (pictures and voices), ElevenLabs (caption timing), Google YouTube (only if you connect it) and Google Play (payments). Each processes data only to provide its service to us.
      </p>
      <h2>Deleting your data</h2>
      <p>In the app, go to Profile, then &ldquo;Delete account and all projects&rdquo;. This removes your account, projects, transcripts and uploaded files.</p>
      <h2>Contact</h2>
      <p>Questions about privacy: write to the developer contact email listed on Rupantar&rsquo;s Google Play page.</p>
    </LegalPage>
  );
}
