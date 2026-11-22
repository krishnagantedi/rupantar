// Single source of truth for plans. Server-side limit checks (module 7)
// must read from here, never from the UI.

export type Currency = "INR" | "USD";
export type PlanId = "free" | "basic" | "pro";

export type Plan = {
  id: PlanId;
  name: string;
  summary: string;
  price: Record<Currency, number>;
  videos: Record<Currency, number>; // generations per month (free: lifetime)
  minutes: Record<Currency, number>;
  model: "standard" | "premium";
  aiCredits: number; // AI video credits a month: motion graphics 1, explainer 3, b-roll 1, dub 1
  captionMinutes: number; // minutes of exact caption timing (speech-to-text) a month
  features: string[];
};

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    summary: "Try it on one video",
    price: { INR: 0, USD: 0 },
    videos: { INR: 1, USD: 1 },
    minutes: { INR: 15, USD: 15 },
    model: "standard",
    aiCredits: 3,
    captionMinutes: 20,
    features: ["One video up to 15 minutes", "Everything in a week's set", "No card needed"],
  },
  {
    id: "basic",
    name: "Basic",
    summary: "For a weekly upload",
    price: { INR: 399, USD: 9 },
    videos: { INR: 10, USD: 20 },
    minutes: { INR: 150, USD: 300 },
    model: "standard",
    aiCredits: 15,
    captionMinutes: 200,
    features: ["Telugu, Hindi, Tamil or English", "Export .txt, .docx and .srt", "Unused videos roll over a month"],
  },
  {
    id: "pro",
    name: "Pro",
    summary: "For two or more uploads a week",
    price: { INR: 799, USD: 19 },
    videos: { INR: 30, USD: 60 },
    minutes: { INR: 450, USD: 900 },
    model: "premium",
    aiCredits: 40,
    captionMinutes: 600,
    features: ["Sharper hooks from our strongest model", "Priority processing", "Unused videos roll over a month"],
  },
];

export function formatPrice(amount: number, currency: Currency) {
  if (amount === 0) return currency === "INR" ? "₹0" : "$0";
  return currency === "INR" ? `₹${amount.toLocaleString("en-IN")}` : `$${amount}`;
}
