export type AppLanguage = 'en' | 'te' | 'hi';

export const LANGUAGE_META: Record<AppLanguage, { code: AppLanguage; label: string; nativeLabel: string }> = {
  en: { code: 'en', label: 'English', nativeLabel: 'English' },
  te: { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  hi: { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
};

export function normalizeLanguage(raw?: string | null): AppLanguage {
  if (!raw) return 'en';
  const v = raw.toLowerCase();
  if (v === 'te' || v.includes('telugu') || v.includes('తెలుగు')) return 'te';
  if (v === 'hi' || v.includes('hindi') || v.includes('हिन्दी') || v.includes('हिंदी')) return 'hi';
  return 'en';
}

const TRANSLATIONS: Record<string, { en: string; te: string; hi: string }> = {
  // Navigation
  'nav.dashboard': { en: 'Dashboard', te: 'డాష్‌బోర్డ్', hi: 'डैशबोर्ड' },
  'nav.gaps': { en: 'Learning Gaps', te: 'లెర్నింగ్ గ్యాప్స్', hi: 'लर्निंग गैप' },
  'nav.smartTests': { en: 'Smart Test Centre', te: 'స్మార్ట్ టెస్ట్ సెంటర్', hi: 'स्मार्ट टेस्ट सेंटर' },
  'nav.labs': { en: 'Practical Lab', te: 'ప్రాక్టికల్ ల్యాబ్', hi: 'प्रैक्टिकल लैब' },
  'nav.mistakes': { en: 'Mistake Replay', te: 'తప్పుల పునశ్చరణ', hi: 'गलती रीप्ले' },
  'nav.readiness': { en: 'My Syllabus & Map', te: 'నా సిలబస్ & పటం', hi: 'मेरा पाठ्यक्रम व मानचित्र' },
  'nav.dna': { en: 'Academic DNA', te: 'అకడమిక్ DNA', hi: 'अकादमिक DNA' },
  'nav.learnAhead': { en: 'Learn Ahead', te: 'ముందుగా నేర్చుకోండి', hi: 'आगे सीखें' },
  'nav.syllabus': { en: 'Syllabus Explorer', te: 'సిలబస్ అన్వేషణ', hi: 'पाठ्यक्रम खोज' },
  'nav.mentor': { en: 'AI Mentor', te: 'AI మెంటర్', hi: 'AI मेंटर' },
  'nav.studyPlan': { en: 'Study Planner', te: 'స్టడీ ప్లానర్', hi: 'अध्ययन योजना' },
  'nav.documents': { en: 'Documents', te: 'డాక్యుమెంట్లు', hi: 'दस्तावेज़' },
  'nav.reports': { en: 'Progress Reports', te: 'ప్రగతి నివేదికలు', hi: 'प्रगति रिपोर्ट' },
  'nav.achievements': { en: 'Streaks & Badges', te: 'స్ట్రీక్స్ & బ్యాడ్జీలు', hi: 'स्ट्रीक व बैज' },
  'nav.profile': { en: 'My Profile', te: 'నా ప్రొఫైల్', hi: 'मेरी प्रोफ़ाइल' },
  'nav.settings': { en: 'Settings', te: 'సెట్టింగులు', hi: 'सेटिंग्स' },

  // Taglines & Brand
  'brand.tagline': {
    en: 'Understand Your Weakness. Master Your Future.',
    te: 'మీ బలహీనతలను అర్థం చేసుకోండి. భవిష్యత్తును జయించండి.',
    hi: 'अपनी कमज़ोरियों को समझें। अपने भविष्य पर विजय पाएँ।',
  },
  'brand.subtitle': {
    en: 'Your Personal Academic Intelligence Platform.',
    te: 'మీ వ్యక్తిగత విద్యా మేధస్సు వేదిక.',
    hi: 'आपका व्यक्तिगत अकादमिक इंटेलिजेंस प्लेटफ़ॉर्म।',
  },
  'cycle.title': {
    en: 'Assess → Diagnose → Teach → Experiment → Retest → Update',
    te: 'పరీక్ష → నిర్ధారణ → బోధన → ప్రయోగం → పునఃపరీక్ష → నవీకరణ',
    hi: 'जाँच → निदान → सीखना → प्रयोग → पुनः परीक्षा → अद्यतन',
  },

  // Common Actions
  'action.start': { en: 'Start', te: 'ప్రారంభించండి', hi: 'शुरू करें' },
  'action.continue': { en: 'Continue', te: 'కొనసాగించండి', hi: 'जारी रखें' },
  'action.submit': { en: 'Submit', te: 'సమర్పించండి', hi: 'जमा करें' },
  'action.save': { en: 'Save', te: 'సేవ్ చేయండి', hi: 'सहेजें' },
  'action.openLesson': { en: 'Open Lesson', te: 'పాఠం తెరవండి', hi: 'पाठ खोलें' },
  'action.openLab': { en: 'Open Lab', te: 'ల్యాబ్ తెరవండి', hi: 'लैब खोलें' },
  'action.retest': { en: 'Retest Now', te: 'ఇప్పుడే పునఃపరీక్ష', hi: 'अभी पुनः परीक्षा लें' },
  'action.checkPrereq': { en: 'Check Prerequisite', te: 'పూర్వ అవసరాన్ని పరీక్షించండి', hi: 'पूर्वापेक्षा जाँचें' },
  'action.markReview': { en: 'Mark for Review', te: 'సమీక్షకు గుర్తించండి', hi: 'समीक्षा के लिए चिह्नित करें' },
  'action.next': { en: 'Next', te: 'తదుపరి', hi: 'अगला' },
  'action.previous': { en: 'Previous', te: 'మునుపటి', hi: 'पिछला' },
  'action.reset': { en: 'Reset', te: 'రీసెట్', hi: 'रीसेट' },
  'action.bilingual': { en: 'Bilingual Terms', te: 'ద్విభాషా పదాలు', hi: 'द्विभाषी शब्द' },
  'action.translationUnavailable': {
    en: 'Verified translation unavailable for this custom item — showing English.',
    te: 'ఈ అనుకూల అంశానికి ధృవీకరించిన అనువాదం అందుబాటులో లేదు — ఆంగ్లంలో చూపబడుతోంది.',
    hi: 'इस कस्टम आइटम के लिए सत्यापित अनुवाद उपलब्ध नहीं है — अंग्रेज़ी में दिखाया जा रहा है।',
  },

  // Dashboard & Mission
  'dash.welcome': { en: 'Welcome back', te: 'మళ్ళీ స్వాగతం', hi: 'वापसी पर स्वागत है' },
  'dash.todaysMission': { en: "Today's Mission", te: 'ఈరోజు లక్ష్యం', hi: 'आज का मिशन' },
  'dash.missionComplete': { en: 'Mission Complete', te: 'లక్ష్యం పూర్తయింది', hi: 'मिशन पूर्ण हुआ' },
  'dash.streak': { en: 'Daily Streak', te: 'రోజువారీ స్ట్రీక్', hi: 'दैनिक स्ट्रीक' },
  'dash.days': { en: 'days', te: 'రోజులు', hi: 'दिन' },
  'dash.overallScore': { en: 'Overall Performance', te: 'మొత్తం పనితీరు', hi: 'कुल प्रदर्शन' },
  'dash.recentAccuracy': { en: 'Recent Accuracy', te: 'ఇటీవలి ఖచ్చితత్వం', hi: 'हाल की सटीकता' },
  'dash.openGaps': { en: 'Learning Gaps', te: 'గుర్తించిన లోపాలు', hi: 'सीखने की कमियाँ' },
  'dash.openMistakes': { en: 'Mistakes to Replay', te: 'పునశ్చరణ చేయాల్సిన తప్పులు', hi: 'दोहराने योग्य गलतियाँ' },
  'dash.min': { en: 'min', te: 'నిమి', hi: 'मिनट' },

  // Learning Gap Detector
  'gaps.title': { en: 'ESCORE Learning Gap Detector', te: 'ESCORE లెర్నింగ్ గ్యాప్ డిటెక్టర్', hi: 'ESCORE लर्निंग गैप डिटेक्टर' },
  'gaps.subtitle': {
    en: 'Evidence-backed diagnosis linking mistakes, misconceptions, and prerequisite readiness.',
    te: 'తప్పులు, అపోహలు మరియు పూర్వ అవసరాల సిద్ధతను అనుసంధానించే ఆధారభరిత నిర్ధారణ.',
    hi: 'गलतियों, भ्रांतियों और पूर्वापेक्षा तैयारी को जोड़ने वाला प्रमाण-आधारित निदान।',
  },
  'gaps.suspected': { en: 'Suspected Learning Gap', te: 'అనుమానిత అభ్యసన లోపం', hi: 'संभावित सीखने की कमी' },
  'gaps.evidence': { en: 'Evidence from Answers', te: 'సమాధానాల నుండి ఆధారం', hi: 'उत्तरों से प्रमाण' },
  'gaps.confidence': { en: 'Evidence Level', te: 'ఆధార స్థాయి', hi: 'प्रमाण स्तर' },
  'gaps.prereqStatus': { en: 'Prerequisite Check', te: 'పూర్వ అవసర పరిశీలన', hi: 'पूर्वापेक्षा जाँच' },
  'gaps.insufficient': {
    en: 'Insufficient evidence — take a short prerequisite check before concluding weakness.',
    te: 'ఆధారం సరిపోదు — బలహీనతను నిర్ధారించే ముందు చిన్న పూర్వ అవసర పరీక్ష రాయండి.',
    hi: 'अपर्याप्त प्रमाण — कमज़ोरी मानने से पहले एक संक्षिप्त पूर्वापेक्षा जाँच लें।',
  },

  // Practical Lab
  'lab.title': { en: 'Interactive Practical Lab', te: 'ఇంటరాక్టివ్ ప్రాక్టికల్ ల్యాబ్', hi: 'इंटरैक्टिव प्रैक्टिकल लैब' },
  'lab.subtitle': {
    en: 'Predict the result, run the deterministic simulation, compare, and verify mastery.',
    te: 'ఫలితాన్ని అంచనా వేయండి, సిమ్యులేషన్ నడపండి, పోల్చి చూడండి, నైపుణ్యాన్ని నిర్ధారించండి.',
    hi: 'परिणाम का अनुमान लगाएँ, सिमुलेशन चलाएँ, तुलना करें और दक्षता सत्यापित करें।',
  },
  'lab.predictionTitle': { en: 'Prediction Challenge', te: 'అంచనా సవాలు', hi: 'अनुमान चुनौती' },
  'lab.saveAndRun': { en: 'Save Prediction & Run Simulation', te: 'అంచనా సేవ్ చేసి సిమ్యులేషన్ నడపండి', hi: 'अनुमान सहेजें और सिमुलेशन चलाएँ' },
  'lab.objective': { en: 'Learning Objective', te: 'అభ్యసన లక్ష్యం', hi: 'अध्ययन उद्देश्य' },
  'lab.observations': { en: 'Guided Observations', te: 'మార్గదర్శక పరిశీలనలు', hi: 'मार्गदर्शित अवलोकन' },
  'lab.masteryCheck': { en: 'Short Mastery Check', te: 'సంక్షిప్త నైపుణ్య పరీక్ష', hi: 'संक्षिप्त दक्षता जाँच' },
  'lab.guidedSimNotice': {
    en: 'Guided Simulation — displays deterministic step-by-step trace, not arbitrary code execution.',
    te: 'మార్గదర్శక సిమ్యులేషన్ — ఇది దశలవారీగా నిర్ధారిత ఫలితాన్ని చూపుతుంది, స్వతంత్ర కోడ్ అమలు కాదు.',
    hi: 'मार्गदर्शित सिमुलेशन — यह चरण-दर-चरण निर्धारित ट्रेस दिखाता है, स्वतंत्र कोड निष्पादन नहीं।',
  },

  // Smart Test Centre
  'test.title': { en: 'Smart Test Centre', te: 'స్మార్ట్ టెస్ట్ సెంటర్', hi: 'स्मार्ट टेस्ट सेंटर' },
  'test.subtitle': {
    en: 'Configurable diagnostic, chapter, prerequisite, daily, and mastery tests with full review.',
    te: 'విషయం, అధ్యాయం, పూర్వ అవసరం మరియు నైపుణ్య పరీక్షలను పూర్తి సమీక్షతో రాయండి.',
    hi: 'पूर्ण समीक्षा के साथ निदानात्मक, अध्याय, पूर्वापेक्षा और दक्षता परीक्षाएँ।',
  },
  'test.confirmSubmit': {
    en: 'Submit Test?',
    te: 'పరీక్షను సమర్పించాలా?',
    hi: 'क्या परीक्षा जमा करें?',
  },
  'test.answered': { en: 'Answered', te: 'సమాధానం ఇచ్చినవి', hi: 'उत्तर दिए गए' },
  'test.unanswered': { en: 'Unanswered', te: 'సమాధానం ఇవ్వనివి', hi: 'अनुत्तरित' },
  'test.marked': { en: 'Marked for review', te: 'సమీక్షకు గుర్తించినవి', hi: 'समीक्षा हेतु चिह्नित' },
  'test.timeLeft': { en: 'Time left', te: 'మిగిలిన సమయం', hi: 'शेष समय' },

  // Mistake Replay
  'replay.title': { en: 'Mistake Replay Centre', te: 'తప్పుల పునశ్చరణ కేంద్రం', hi: 'गलती रीप्ले केंद्र' },
  'replay.subtitle': {
    en: 'Revisit past mistakes with explanations, prerequisites, and fresh verification questions.',
    te: 'వివరణలు, పూర్వ అవసరాలు మరియు కొత్త అభ్యాస ప్రశ్నలతో పాత తప్పులను మళ్ళీ సమీక్షించండి.',
    hi: 'व्याख्या, पूर्वापेक्षा और नए अभ्यास प्रश्नों के साथ पिछली गलतियों को दोहराएँ।',
  },

  // My Syllabus & Readiness Map
  'map.title': { en: 'My Syllabus & Readiness Map', te: 'నా సిలబస్ & సిద్ధత పటం', hi: 'मेरा पाठ्यक्रम और तैयारी मानचित्र' },
  'map.subtitle': {
    en: 'Built strictly from your confirmed syllabus — you decide what to review, link, learn, and assess.',
    te: 'మీరు నిర్ధారించిన సిలబస్ ఆధారంగానే రూపొందించబడింది — ఏమి చదవాలో, పరీక్షించాలో మీరే నిర్ణయిస్తారు.',
    hi: 'आपके द्वारा पुष्ट किए गए पाठ्यक्रम से निर्मित — क्या पढ़ना, जोड़ना और जाँचना है, यह आप तय करते हैं।',
  },
  'map.uploadBtn': { en: 'Upload Syllabus', te: 'సిలబస్ అప్‌లోడ్ చేయండి', hi: 'पाठ्यक्रम अपलोड करें' },
  'map.emptyTitle': { en: 'Your learning map starts with your syllabus', te: 'మీ అభ్యసన పటం మీ సిలబస్‌తో మొదలవుతుంది', hi: 'आपका मानचित्र आपके पाठ्यक्रम से शुरू होता है' },
  'map.emptyBody': {
    en: 'Upload a PDF, photo, or Word (.docx) file — or paste/enter your chapters manually. Nothing is marked weak or mastered until you take a check.',
    te: 'PDF, ఫోటో లేదా Word (.docx) ఫైల్ అప్‌లోడ్ చేయండి — లేదా అధ్యాయాలను మీరే నమోదు చేయండి. మీరు పరీక్ష రాసేవరకు ఏ అంశమూ బలహీనంగా గుర్తించబడదు.',
    hi: 'PDF, फ़ोटो या Word (.docx) अपलोड करें — या अपने अध्याय स्वयं लिखें। आपके जाँच लेने से पहले कोई विषय कमज़ोर नहीं माना जाता।',
  },
  'map.viewMap': { en: 'Interactive Map', te: 'ఇంటరాక్టివ్ పటం', hi: 'इंटरैक्टिव मानचित्र' },
  'map.viewList': { en: 'List View', te: 'జాబితా వీక్షణ', hi: 'सूची दृश्य' },
  'map.legendChapter': { en: 'Chapter order (syllabus sequence)', te: 'అధ్యాయ క్రమం (సిలబస్ వరుస)', hi: 'अध्याय क्रम (पाठ्यक्रम अनुक्रम)' },
  'map.legendConfirmed': { en: 'Confirmed prerequisite', te: 'నిర్ధారిత పూర్వ అవసరం', hi: 'पुष्ट पूर्वापेक्षा' },
  'map.legendSuggested': { en: 'Suggested prerequisite (unconfirmed)', te: 'సూచించిన పూర్వ అవసరం (నిర్ధారించనిది)', hi: 'सुझाई गई पूर्वापेक्षा (अपुष्ट)' },
  'map.state.not_yet_assessed': { en: 'Not assessed', te: 'పరీక్షించలేదు', hi: 'जाँचा नहीं गया' },
  'map.state.student_reported_difficulty': { en: 'Student reported difficulty', te: 'విద్యార్థి తెలిపిన కష్టం', hi: 'छात्र द्वारा बताई कठिनाई' },
  'map.state.currently_learning': { en: 'Practising', te: 'అభ్యాసం చేస్తున్నారు', hi: 'अभ्यास जारी' },
  'map.state.insufficient_evidence': { en: 'Practising (insufficient evidence)', te: 'అభ్యాసం (ఆధారం సరిపోదు)', hi: 'अभ्यास (अपर्याप्त प्रमाण)' },
  'map.state.needs_practice': { en: 'Needs improvement', te: 'మెరుగుదల అవసరం', hi: 'सुधार की आवश्यकता' },
  'map.state.demonstrated_mastery': { en: 'Mastered', te: 'నైపుణ్యం సాధించారు', hi: 'दक्षता प्राप्त' },
  'map.state.upcoming_topic': { en: 'Not assessed', te: 'పరీక్షించలేదు', hi: 'जाँचा नहीं गया' },
  'map.action.learn': { en: 'Learn', te: 'నేర్చుకోండి', hi: 'सीखें' },
  'map.action.practise': { en: 'Practise', te: 'అభ్యాసం చేయండి', hi: 'अभ्यास करें' },
  'map.action.readinessTest': { en: 'Take a readiness test', te: 'సిద్ధత పరీక్ష రాయండి', hi: 'तैयारी जाँच लें' },
  'map.action.lab': { en: 'Open Practical Lab', te: 'ప్రాక్టికల్ ల్యాబ్ తెరవండి', hi: 'प्रैक्टिकल लैब खोलें' },
  'map.confirmSyllabus': { en: 'Confirm syllabus', te: 'సిలబస్ నిర్ధారించండి', hi: 'पाठ्यक्रम की पुष्टि करें' },
  'map.stepInput': { en: '1. Upload or enter', te: '1. అప్‌లోడ్ లేదా నమోదు', hi: '1. अपलोड या दर्ज करें' },
  'map.stepReview': { en: '2. Review & edit', te: '2. సమీక్ష & సవరణ', hi: '2. समीक्षा व संपादन' },
  'map.stepConfirm': { en: '3. Confirm', te: '3. నిర్ధారణ', hi: '3. पुष्टि' },
  'map.notBlocked': {
    en: 'Suggestions are optional — you can open any chapter or topic in any order.',
    te: 'సూచనలు ఐచ్ఛికం మాత్రమే — మీరు ఏ అధ్యాయాన్నైనా ఎప్పుడైనా తెరవవచ్చు.',
    hi: 'सुझाव वैकल्पिक हैं — आप किसी भी अध्याय या विषय को कभी भी खोल सकते हैं।',
  },
  'map.externalTag': { en: 'Optional outside syllabus', te: 'సిలబస్ బయట ఐచ్ఛిక అంశం', hi: 'पाठ्यक्रम से बाहर वैकल्पिक' },

  // Empty Dashboard & Problem Input
  'empty.title': { en: 'Welcome to ESCORE!', te: 'ESCORE కు స్వాగతం!', hi: 'ESCORE में आपका स्वागत है!' },
  'empty.subtitle': {
    en: 'Your learning journey starts with your own syllabus.',
    te: 'మీ అభ్యసన ప్రయాణం మీ స్వంత సిలబస్‌తో మొదలవుతుంది.',
    hi: 'आपकी सीखने की यात्रा आपके अपने पाठ्यक्रम से शुरू होती है।',
  },
  'empty.body': {
    en: 'Upload your syllabus and tell us what you want to improve. ESCORE will create a personalized learning plan based on your academic needs.',
    te: 'మీ సిలబస్‌ను అప్‌లోడ్ చేసి, మీరు ఏమి మెరుగుపరుచుకోవాలనుకుంటున్నారో చెప్పండి. ESCORE మీ అవసరాల ఆధారంగా వ్యక్తిగత ప్రణాళికను రూపొందిస్తుంది.',
    hi: 'अपना पाठ्यक्रम अपलोड करें और बताएँ कि आप क्या सुधारना चाहते हैं। ESCORE आपकी ज़रूरतों के अनुसार व्यक्तिगत योजना बनाएगा।',
  },
  'empty.uploadBtn': { en: 'Upload My Syllabus', te: 'నా సిలబస్ అప్‌లోడ్ చేయండి', hi: 'मेरा पाठ्यक्रम अपलोड करें' },
  'empty.manualBtn': { en: 'Enter Syllabus Manually', te: 'సిలబస్‌ను చేతితో నమోదు చేయండి', hi: 'पाठ्यक्रम स्वयं दर्ज करें' },
  'empty.problemBtn': { en: 'Describe My Problem', te: 'నా సమస్యను వివరించండి', hi: 'अपनी समस्या बताएँ' },
  'problem.heading': { en: 'What are you struggling with?', te: 'మీకు ఎక్కడ కష్టంగా ఉంది?', hi: 'आपको कहाँ कठिनाई हो रही है?' },
  'gap.student_reported_difficulty': { en: 'Student-reported difficulty', te: 'విద్యార్థి తెలిపిన కష్టం', hi: 'छात्र द्वारा बताई गई कठिनाई' },
  'gap.assessment_confirmed_difficulty': { en: 'Assessment-confirmed difficulty', te: 'పరీక్ష ద్వారా నిర్ధారిత కష్టం', hi: 'परीक्षा द्वारा पुष्ट कठिनाई' },
  'gap.possible_prerequisite_gap': { en: 'Possible prerequisite gap', te: 'సంభావ్య పూర్వ అవసర లోపం', hi: 'संभावित पूर्वापेक्षा कमी' },
  'gap.insufficient_evidence': { en: 'Insufficient evidence', te: 'ఆధారం సరిపోదు', hi: 'अपर्याप्त प्रमाण' },

  // Streak & Profile
  'streak.encouragement': {
    en: 'Every small step builds lasting mastery. Come back whenever you are ready — your progress stays safe.',
    te: 'ప్రతి చిన్న అడుగు శాశ్వత నైపుణ్యాన్ని నిర్మిస్తుంది. మీరు సిద్ధంగా ఉన్నప్పుడు తిరిగి రండి — మీ ప్రగతి సురక్షితంగా ఉంటుంది.',
    hi: 'हर छोटा कदम स्थायी समझ बनाता है। जब आप तैयार हों लौट आएँ — आपकी प्रगति सुरक्षित रहती है।',
  },
  'profile.title': { en: 'My Academic Profile', te: 'నా విద్యా ప్రొఫైల్', hi: 'मेरी अकादमिक प्रोफ़ाइल' },
  // Visual Topic Explorer
  'explorer.back': { en: 'Back to Readiness Map', te: 'సిద్ధత పటానికి తిరిగి వెళ్ళండి', hi: 'तैयारी मानचित्र पर वापस जाएँ' },
  'explorer.openVisual': { en: 'Explore Visually', te: 'దృశ్యరూపంలో అన్వేషించండి', hi: 'दृश्य रूप से देखें' },
  'explorer.visualSection': { en: 'Interactive Visual Diagram', te: 'ఇంటరాక్టివ్ దృశ్య చిత్రం', hi: 'इंटरैक्टिव दृश्य आरेख' },
  'explorer.understand': { en: 'Understand the Concept', te: 'భావనను అర్థం చేసుకోండి', hi: 'अवधारणा को समझें' },
  'explorer.visualExplain': { en: 'Visual Explanation', te: 'దృశ్య వివరణ', hi: 'दृश्य व्याख्या' },
  'explorer.applications': { en: 'Real-World Applications', te: 'నిజ జీవిత అనువర్తనాలు', hi: 'व्यावहारिक उपयोग' },
  'explorer.workedExamples': { en: 'Worked Examples', te: 'సాధించిన ఉదాహరణలు', hi: 'हल किए गए उदाहरण' },
  'explorer.selfCheck': { en: 'Check Your Understanding', te: 'మీ అవగాహనను పరిశీలించండి', hi: 'अपनी समझ जाँचें' },
  'explorer.selfCheckNote': {
    en: 'Informal self-check — does not alter graded mastery until you complete a Readiness Test.',
    te: 'అనధికారిక స్వీయ పరీక్ష — మీరు సిద్ధత పరీక్ష పూర్తి చేసే వరకు గ్రేడ్ నైపుణ్యాన్ని మార్చదు.',
    hi: 'अनौपचारिक स्व-जाँच — तैयारी परीक्षा पूरी किए बिना यह ग्रेड की गई दक्षता नहीं बदलती।',
  },
  'explorer.bookmark': { en: 'Mark for Later', te: 'తర్వాత చూడటానికి గుర్తించండి', hi: 'बाद के लिए सहेजें' },
  'explorer.bookmarked': { en: 'Saved for Later', te: 'తర్వాత కోసం సేవ్ చేయబడింది', hi: 'बाद के लिए सहेजा गया' },
  'explorer.fullscreen': { en: 'Fullscreen', te: 'పూర్తి స్క్రీన్', hi: 'पूर्ण स्क्रीन' },
  'explorer.loading': { en: 'Preparing visual explanation…', te: 'దృశ్య వివరణ సిద్ధమవుతోంది…', hi: 'दृश्य व्याख्या तैयार हो रही है…' },
  'profile.demoNotice': {
    en: 'Fictional demonstration data',
    te: 'కల్పిత ప్రదర్శన డేటా',
    hi: 'काल्पनिक प्रदर्शन डेटा',
  },
};

// Verified multilingual topic names for core demo topics
const TOPIC_TRANSLATIONS: Record<string, { te: string; hi: string }> = {
  'elem-fractions': { te: 'భిన్నాలు & దశాంశాలు', hi: 'भिन्न और दशमलव' },
  'mid-linear': { te: 'రేఖీయ సమీకరణాలు', hi: 'रैखिक समीकरण' },
  'c10-quadratics': { te: 'వర్గ సమీకరణాలు', hi: 'द्विघात समीकरण' },
  'c10-trig': { te: 'త్రికోణమితి', hi: 'त्रिकोणमिति' },
  'c10-electricity': { te: 'విద్యుత్తు & ఓం నియమం', hi: 'विद्युत और ओम का नियम' },
  'c10-stats': { te: 'సాంఖ్యక శాస్త్రం & సంభావ్యత', hi: 'सांख्यिकी और प्रायिकता' },
  'int-diff': { te: 'అవకలనం & చైన్ రూల్', hi: 'अवकलन और शृंखला नियम' },
  'btech-integration': { te: 'సమాకలన పద్ధతులు', hi: 'समाकलन तकनीकें' },
  'btech-dsa': { te: 'సమయ సంక్లిష్టత & ట్రీస్', hi: 'समय जटिलता और ट्रीज़' },
  'btech-os': { te: 'ఆపరేటింగ్ సిస్టమ్స్ & డెడ్‌లాక్స్', hi: 'ऑपरेटिंग सिस्टम और डेडलॉक' },
  'btech-dbms': { te: 'DBMS సాధారణీకరణ', hi: 'DBMS सामान्यीकरण' },
};

// Verified translations for core demo assessment questions (preserves formulas cleanly)
export const QUESTION_TRANSLATIONS: Record<
  string,
  { te?: { prompt: string; explanation: string; hint?: string }; hi?: { prompt: string; explanation: string; hint?: string } }
> = {
  'q-int-up-1': {
    te: {
      prompt: '∫ 3x² dx విలువను కనుగొనండి (సమాకలన స్థిరాంకం C తో).',
      hint: 'పవర్ రూల్ ఉపయోగించండి: ఘాతాన్ని 1 పెంచి కొత్త ఘాతంతో భాగించండి.',
      explanation: '∫ 3x² dx = 3 · (x³ / 3) + C = x³ + C. x³ ని అవకలనం చేస్తే తిరిగి 3x² వస్తుంది.',
    },
    hi: {
      prompt: '∫ 3x² dx का मान ज्ञात करें (समाकलन स्थिरांक C सहित)।',
      hint: 'घात नियम का उपयोग करें: घात में 1 जोड़ें और नई घात से भाग दें।',
      explanation: '∫ 3x² dx = 3 · (x³ / 3) + C = x³ + C। x³ का अवकलन करने पर वापस 3x² मिलता है।',
    },
  },
  'q-diff-up-1': {
    te: {
      prompt: 'f(x) = (2x + 3)² కి అవకలనం f′(x) కనుగొనండి.',
      hint: 'చైన్ రూల్ ప్రకారం ముందుగా బాహ్య అవకలనం చేసి లోపలి అవకలనంతో గుణించండి.',
      explanation: 'f′(x) = 2(2x + 3) · 2 = 4(2x + 3). లోపలి భాగం 2x + 3 అవకలనం 2.',
    },
    hi: {
      prompt: 'f(x) = (2x + 3)² का अवकलन f′(x) ज्ञात करें।',
      hint: 'शृंखला नियम के अनुसार बाहरी अवकलन को आंतरिक अवकलन से गुणा करें।',
      explanation: 'f′(x) = 2(2x + 3) · 2 = 4(2x + 3)। आंतरिक फलन 2x + 3 का अवकलन 2 है।',
    },
  },
  'q-elec-num-1': {
    te: {
      prompt: '12V బ్యాటరీని 4Ω నిరోధకానికి కలిపితే విద్యుత్ ప్రవాహం (I) ఎంత?',
      hint: 'ఓం నియమం I = V / R ఉపయోగించండి.',
      explanation: 'ఓం నియమం ప్రకారం I = V / R = 12 / 4 = 3 A.',
    },
    hi: {
      prompt: 'यदि 12V की बैटरी को 4Ω प्रतिरोधक से जोड़ा जाए तो विद्युत धारा (I) कितनी होगी?',
      hint: 'ओम के नियम I = V / R का उपयोग करें।',
      explanation: 'ओम के नियम से I = V / R = 12 / 4 = 3 A।',
    },
  },
  'q-quad-1': {
    te: {
      prompt: 'వర్గ సమీకరణం x² − 5x + 6 = 0 యొక్క మూలాలను కనుగొనండి.',
      hint: 'మొత్తం 5 మరియు లబ్ధం 6 వచ్చే రెండు సంఖ్యలను కనుగొనండి.',
      explanation: '(x − 2)(x − 3) = 0 కాబట్టి x = 2 లేదా x = 3.',
    },
    hi: {
      prompt: 'द्विघात समीकरण x² − 5x + 6 = 0 के मूल ज्ञात करें।',
      hint: 'ऐसी दो संख्याएँ खोजें जिनका योग 5 और गुणनफल 6 हो।',
      explanation: '(x − 2)(x − 3) = 0 इसलिए x = 2 या x = 3।',
    },
  },
};

export function t(key: string, lang: AppLanguage, bilingual = false): string {
  const entry = TRANSLATIONS[key];
  if (!entry) return key;
  if (lang === 'en') return entry.en;
  const localized = entry[lang];
  if (bilingual && localized !== entry.en) {
    return `${localized} (${entry.en})`;
  }
  return localized;
}

export function translateTopicName(
  topicId: string,
  englishName: string,
  lang: AppLanguage,
  bilingual = false,
): string {
  if (lang === 'en') return englishName;
  const entry = TOPIC_TRANSLATIONS[topicId];
  if (!entry) return englishName;
  const localized = entry[lang];
  return bilingual ? `${localized} (${englishName})` : localized;
}

export function getTranslatedQuestion(
  questionId: string,
  fallbackPrompt: string,
  fallbackExplanation: string,
  fallbackHint: string,
  lang: AppLanguage,
): { prompt: string; explanation: string; hint: string; verifiedTranslation: boolean } {
  if (lang === 'en') {
    return {
      prompt: fallbackPrompt,
      explanation: fallbackExplanation,
      hint: fallbackHint,
      verifiedTranslation: true,
    };
  }
  const entry = QUESTION_TRANSLATIONS[questionId]?.[lang];
  if (!entry) {
    return {
      prompt: fallbackPrompt,
      explanation: fallbackExplanation,
      hint: fallbackHint,
      verifiedTranslation: false,
    };
  }
  return {
    prompt: entry.prompt,
    explanation: entry.explanation,
    hint: entry.hint ?? fallbackHint,
    verifiedTranslation: true,
  };
}
