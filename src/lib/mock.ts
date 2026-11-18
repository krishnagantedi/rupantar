// Sample data so every screen can be reviewed before the backend exists.
// Replaced by Supabase queries and generation jobs in modules 2-5.
import type { LangId, WritingStyle } from "./prefs";

export type ProjectStatus = "ready" | "transcribing" | "generating" | "needs-upload";

export type Project = {
  id: string;
  title: string;
  source: "youtube" | "upload";
  durationMin: number;
  status: ProjectStatus;
  when: string;
  shorts: number;
  posts: number;
  tone: "teal" | "coral" | "amber" | "plum";
};

export const PROJECTS: Project[] = [
  { id: "sip-vs-fd", title: "SIP vs FD: which is better?", source: "youtube", durationMin: 28, status: "ready", when: "Today", shorts: 10, posts: 6, tone: "teal" },
  { id: "first-salary", title: "How to plan your first salary", source: "upload", durationMin: 41, status: "generating", when: "Today", shorts: 0, posts: 0, tone: "coral" },
  { id: "credit-card-traps", title: "Credit card traps nobody explains", source: "youtube", durationMin: 19, status: "ready", when: "Nov 12", shorts: 10, posts: 6, tone: "amber" },
  { id: "podcast-ep-12", title: "Podcast ep. 12 with a CA", source: "youtube", durationMin: 64, status: "needs-upload", when: "Nov 10", shorts: 0, posts: 0, tone: "plum" },
];

export type ShortScript = { hook: string; body: string; cta: string; caption: string; from: string; seconds: number };
export type TranscriptLine = { at: string } & Record<WritingStyle, string>;
export type Pack = {
  shorts: ShortScript[];
  posts: { channel: "LinkedIn" | "X"; text: string }[];
  thread: string[];
  hashtags: string[];
  transcript: TranscriptLine[];
};

const SPANS = [
  { from: "00:12–00:31", seconds: 38 },
  { from: "04:12–04:52", seconds: 45 },
  { from: "06:40–07:22", seconds: 42 },
];

function shorts(rows: [string, string, string, string][]): ShortScript[] {
  return rows.map(([hook, body, cta, caption], i) => ({ hook, body, cta, caption, ...SPANS[i] }));
}

const same = (s: string) => ({ native: s, roman: s, mixed: s });

export const PACKS: Record<LangId, Pack> = {
  te: {
    shorts: shorts([
      ["మీ FD మీకు loss ఇస్తోంది. తెలుసా?", "Inflation 6%, FD 7%. Real return ఒక్క శాతం. Tax కట్ అయ్యాక అది కూడా zero.", "పూర్తి comparison కోసం full video చూడండి.", "FD = safe? ఒకసారి లెక్క చూడండి"],
      ["Market పడితే భయపడకండి. అదే మీ chance.", "SIP లో market పడినప్పుడు అదే amount కి ఎక్కువ units వస్తాయి. అదే అసలు magic.", "మీ first SIP ఈ నెలే start చేయండి.", "Crash = discount sale"],
      ["₹500 తో start చేయొచ్చా? చేయొచ్చు.", "SIP కి పెద్ద amount అక్కర్లేదు. ప్రతి నెలా regular గా పెట్టడమే important.", "Comment లో మీ monthly amount చెప్పండి.", "చిన్న amount, పెద్ద habit"],
    ]),
    posts: [
      { channel: "LinkedIn", text: "చాలా మంది FD ని safe అనుకుంటారు. కానీ inflation 6% ఉంటే, 7% FD ఇచ్చేది ఒక్క శాతం real return మాత్రమే. Tax తర్వాత అది కూడా ఉండదు.\n\nSafe అంటే విలువ తగ్గకుండా ఉండటం. ఆ లెక్కలో SIP మీద ఒకసారి ఆలోచించండి." },
      { channel: "X", text: "FD 7%. Inflation 6%. Tax తర్వాత మీ real return దాదాపు zero. Safe అనుకున్నది నిజంగా safe ఆ?" },
    ],
    thread: [
      "FD vs SIP: ఒక్క thread లో clear గా 🧵",
      "1. FD 7% ఇస్తుంది. Inflation 6%. అసలు పెరిగింది ఒక్క శాతమే.",
      "2. FD interest మీద tax పడుతుంది. ఆ ఒక్క శాతం కూడా పోతుంది.",
      "3. SIP లో ప్రతి నెలా fixed amount. Market పడితే ఎక్కువ units.",
      "4. Emergency fund FD లో ఉంచండి. Growth కోసం SIP.",
    ],
    hashtags: ["#TeluguFinance #SIP #MutualFunds #PersonalFinanceTelugu", "#FDvsSIP #TeluguYouTube #MoneyTips #Investing", "#TeluguShorts #FinancialFreedom #Savings #Inflation"],
    transcript: [
      { at: "00:12", native: "చాలా మంది ఎఫ్‌డీ నే సేఫ్ అనుకుంటారు.", roman: "Chaala mandi FD ne safe anukuntaaru.", mixed: "చాలా మంది FD నే safe అనుకుంటారు." },
      { at: "00:17", native: "కానీ ద్రవ్యోల్బణం ఆరు శాతం ఉంటే, మీ ఎఫ్‌డీ ఏడు శాతం ఇస్తే, అసలు లాభం ఒక్క శాతమే.", roman: "Kaani inflation aaru shaatam unte, mee FD edu shaatam iste, real return okka shaatame.", mixed: "కానీ inflation 6% ఉంటే, మీ FD 7% ఇస్తే, real return ఒక్క శాతమే." },
      { at: "04:31", native: "మార్కెట్ పడినప్పుడు మీకు ఎక్కువ యూనిట్లు వస్తాయి. అదే అసలు మ్యాజిక్.", roman: "Market padinappudu meeku ekkuva units vasthaayi. Ade asalu magic.", mixed: "Market పడినప్పుడు మీకు ఎక్కువ units వస్తాయి. అదే అసలు magic." },
    ],
  },
  hi: {
    shorts: shorts([
      ["आपकी FD आपको loss दे रही है. पता है?", "Inflation 6%, FD 7%. Real return सिर्फ़ एक प्रतिशत. Tax के बाद वो भी zero.", "पूरा comparison full video में देखिए.", "FD = safe? एक बार हिसाब लगाइए"],
      ["Market गिरे तो डरिए मत. यही आपका chance है.", "SIP में market गिरने पर उसी amount में ज़्यादा units मिलती हैं. यही असली magic है.", "अपनी पहली SIP इसी महीने शुरू कीजिए.", "Crash = discount sale"],
      ["₹500 से शुरू कर सकते हैं? बिल्कुल.", "SIP के लिए बड़ी amount नहीं चाहिए. हर महीने regular डालना ही important है.", "Comment में अपनी monthly amount बताइए.", "छोटी amount, बड़ी habit"],
    ]),
    posts: [
      { channel: "LinkedIn", text: "ज़्यादातर लोग FD को safe मानते हैं. लेकिन inflation 6% हो तो 7% की FD सिर्फ़ एक प्रतिशत real return देती है. Tax के बाद वो भी नहीं बचता.\n\nSafe का मतलब है पैसे की value बनी रहे. उस हिसाब से SIP पर एक बार सोचिए." },
      { channel: "X", text: "FD 7%. Inflation 6%. Tax के बाद real return लगभग zero. जिसे safe समझा, क्या वो सच में safe है?" },
    ],
    thread: [
      "FD vs SIP: एक thread में साफ़-साफ़ 🧵",
      "1. FD 7% देती है. Inflation 6%. असली बढ़त सिर्फ़ एक प्रतिशत.",
      "2. FD के interest पर tax लगता है. वो एक प्रतिशत भी चला जाता है.",
      "3. SIP में हर महीने fixed amount. Market गिरे तो ज़्यादा units.",
      "4. Emergency fund FD में रखिए. Growth के लिए SIP.",
    ],
    hashtags: ["#HindiFinance #SIP #MutualFunds #PaisaTips", "#FDvsSIP #HindiYouTube #Investing #Savings", "#HindiShorts #FinancialFreedom #Inflation #MoneyTips"],
    transcript: [
      { at: "00:12", native: "ज़्यादातर लोग एफडी को ही सुरक्षित मानते हैं।", roman: "Zyaadatar log FD ko hi safe maante hain.", mixed: "ज़्यादातर लोग FD को ही safe मानते हैं।" },
      { at: "00:17", native: "लेकिन महंगाई छह प्रतिशत हो और एफडी सात प्रतिशत दे, तो असली फ़ायदा सिर्फ़ एक प्रतिशत है।", roman: "Lekin inflation chhah percent ho aur FD saat percent de, to real return sirf ek percent hai.", mixed: "लेकिन inflation 6% हो और FD 7% दे, तो real return सिर्फ़ एक प्रतिशत है।" },
      { at: "04:31", native: "बाज़ार गिरने पर आपको ज़्यादा यूनिट मिलती हैं। यही असली जादू है।", roman: "Market girne par aapko zyaada units milti hain. Yahi asli magic hai.", mixed: "Market गिरने पर आपको ज़्यादा units मिलती हैं। यही असली magic है।" },
    ],
  },
  ta: {
    shorts: shorts([
      ["உங்க FD உங்களுக்கு loss கொடுக்குது. தெரியுமா?", "Inflation 6%, FD 7%. Real return ஒரே ஒரு சதவீதம். Tax போனா அதுவும் zero.", "முழு comparison-க்கு full video பாருங்க.", "FD = safe? ஒரு தடவை கணக்கு போடுங்க"],
      ["Market விழுந்தா பயப்படாதீங்க. அதுதான் உங்க chance.", "SIP-ல market விழும்போது அதே amount-க்கு அதிக units கிடைக்கும். அதுதான் உண்மையான magic.", "உங்க first SIP-ஐ இந்த மாசமே start பண்ணுங்க.", "Crash = discount sale"],
      ["₹500-ல start பண்ணலாமா? பண்ணலாம்.", "SIP-க்கு பெரிய amount தேவையில்லை. ஒவ்வொரு மாசமும் regular-ஆ போடுறதுதான் important.", "Comment-ல உங்க monthly amount சொல்லுங்க.", "சின்ன amount, பெரிய habit"],
    ]),
    posts: [
      { channel: "LinkedIn", text: "நிறைய பேர் FD-ஐ safe-னு நினைக்கிறாங்க. ஆனா inflation 6% இருந்தா, 7% FD தர்றது ஒரு சதவீதம் real return மட்டும்தான். Tax-க்கு அப்புறம் அதுவும் இல்லை.\n\nSafe-னா பணத்தோட value குறையாம இருக்கணும். அந்த கணக்குல SIP பத்தி ஒரு தடவை யோசிங்க." },
      { channel: "X", text: "FD 7%. Inflation 6%. Tax-க்கு அப்புறம் real return கிட்டத்தட்ட zero. Safe-னு நினைச்சது உண்மையிலேயே safe-ஆ?" },
    ],
    thread: [
      "FD vs SIP: ஒரே thread-ல clear-ஆ 🧵",
      "1. FD 7% தருது. Inflation 6%. உண்மையான வளர்ச்சி ஒரு சதவீதம்தான்.",
      "2. FD interest-க்கு tax உண்டு. அந்த ஒரு சதவீதமும் போயிடும்.",
      "3. SIP-ல ஒவ்வொரு மாசமும் fixed amount. Market விழுந்தா அதிக units.",
      "4. Emergency fund FD-ல வைங்க. Growth-க்கு SIP.",
    ],
    hashtags: ["#TamilFinance #SIP #MutualFunds #PanamTips", "#FDvsSIP #TamilYouTube #Investing #Savings", "#TamilShorts #FinancialFreedom #Inflation #MoneyTips"],
    transcript: [
      { at: "00:12", native: "நிறைய பேர் எஃப்டி தான் பாதுகாப்புன்னு நினைக்கிறாங்க.", roman: "Niraiya per FD thaan safe-nu ninaikkiraanga.", mixed: "நிறைய பேர் FD தான் safe-னு நினைக்கிறாங்க." },
      { at: "00:17", native: "ஆனா பணவீக்கம் ஆறு சதவீதம், எஃப்டி ஏழு சதவீதம்னா, உண்மையான லாபம் ஒரு சதவீதம் தான்.", roman: "Aanaa inflation aaru percent, FD ezhu percent-naa, real return oru percent thaan.", mixed: "ஆனா inflation 6%, FD 7%-னா, real return ஒரு சதவீதம் தான்." },
      { at: "04:31", native: "சந்தை விழும்போது உங்களுக்கு அதிக யூனிட்கள் கிடைக்கும். அதுதான் உண்மையான மேஜிக்.", roman: "Market vizhumbothu ungalukku adhiga units kidaikkum. Adhuthaan unmaiyaana magic.", mixed: "Market விழும்போது உங்களுக்கு அதிக units கிடைக்கும். அதுதான் உண்மையான magic." },
    ],
  },
  en: {
    shorts: shorts([
      ["Your FD is quietly losing you money.", "Inflation is 6%. Your FD pays 7%. That's a 1% real return, and tax takes even that.", "Watch the full video for the complete comparison.", "Is your FD really safe?"],
      ["Markets falling? That's your chance.", "In a SIP, a falling market buys you more units for the same amount. That's the real magic.", "Start your first SIP this month.", "A crash is a discount sale"],
      ["Can you start with ₹500? Yes.", "A SIP doesn't need a big amount. Investing every month, without a break, is what matters.", "Tell me your monthly amount in the comments.", "Small amount, big habit"],
    ]),
    posts: [
      { channel: "LinkedIn", text: "Most people think an FD is safe. But with 6% inflation, a 7% FD gives you a 1% real return, and tax takes most of that.\n\nSafe should mean your money keeps its value. By that measure, a SIP deserves a second look." },
      { channel: "X", text: "FD: 7%. Inflation: 6%. After tax, your real return is close to zero. Is \"safe\" actually safe?" },
    ],
    thread: [
      "FD vs SIP, explained in one thread 🧵",
      "1. An FD pays 7%. Inflation is 6%. Your real gain is just 1%.",
      "2. FD interest is taxed, so even that 1% shrinks.",
      "3. A SIP invests a fixed amount every month. When markets fall, you buy more units.",
      "4. Keep your emergency fund in an FD. Use a SIP for growth.",
    ],
    hashtags: ["#PersonalFinance #SIP #MutualFunds #MoneyTips", "#FDvsSIP #Investing #Savings #India", "#FinanceShorts #FinancialFreedom #Inflation #Wealth"],
    transcript: [
      { at: "00:12", ...same("Most people think an FD is the safe choice.") },
      { at: "00:17", ...same("But if inflation is 6% and your FD pays 7%, your real return is just 1%.") },
      { at: "04:31", ...same("When the market falls, you get more units. That's the real magic.") },
    ],
  },
};

/* Sample usage for charts on the Home and Usage screens */
export const USAGE = {
  videosUsed: 4,
  videosLimit: 10,
  rolledOver: 2,
  minutesUsed: 112,
  minutesLimit: 150,
  piecesThisWeek: [3, 5, 2, 8, 4, 6, 1], // pieces published Mon-Sun
  piecesByWeek: [12, 18, 15, 26, 22, 31, 28, 34], // last 8 weeks
};
