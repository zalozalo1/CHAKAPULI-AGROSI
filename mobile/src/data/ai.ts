import { Language } from '@/types';

interface Suggestion {
  en: string;
  ka: string;
}

export const suggestedQuestions: Suggestion[] = [
  { en: 'When should I plant tomatoes?', ka: 'როდის დავრგა პომიდორი?' },
  { en: 'How do I protect grapes from mildew?', ka: 'როგორ დავიცვა ვაზი ნაცრისგან?' },
  { en: "What's good to grow in Kakheti?", ka: 'რა ხარობს კარგად კახეთში?' },
  { en: 'How often should I water in summer?', ka: 'რამდენად ხშირად მოვრწყა ზაფხულში?' },
  { en: 'Natural ways to stop aphids?', ka: 'ბუგრების ბუნებრივი კონტროლი?' },
];

interface Rule {
  keywords: string[];
  en: string;
  ka: string;
}

const rules: Rule[] = [
  {
    keywords: ['tomato', 'პომიდორ'],
    en: 'Plant tomatoes after the last frost, usually mid-to-late spring. Give them full sun, stake the plants, and water at the base to avoid leaf disease. Remove side shoots for bigger fruit. 🍅',
    ka: 'პომიდორი დარგე ბოლო ყინვის შემდეგ, გაზაფხულის შუა-ბოლოს. მიეცი სრული მზე, დაუყენე სარი და მორწყე ფუძესთან. გვერდითი ყლორტები მოაშორე მსხვილი ნაყოფისთვის. 🍅',
  },
  {
    keywords: ['grape', 'vine', 'mildew', 'ვაზ', 'ყურძ', 'ნაცარ'],
    en: 'For grapevines, ensure good airflow by pruning and training on trellises. In humid weeks watch for powdery mildew and remove affected leaves early. A copper or sulfur-based treatment helps if pressure is high. 🍇',
    ka: 'ვაზისთვis უზრუნველყავი ჰაერის მიმოცვლა გასხვლითა და შპალერზე გაყვანით. ნოტიო კვირებში მიადევნე თვალი ნაცარს და დაზიანებული ფოთლები ადრევე მოაშორე. სპილენძის ან გოგირდის ხსნარი დაგეხმარება. 🍇',
  },
  {
    keywords: ['kakheti', 'kakhet', 'კახეთ'],
    en: 'Kakheti has warm, continental summers — ideal for grapes (Saperavi, Rkatsiteli), wheat, sunflower and stone fruit. Its qvevri winemaking is world-famous. 🍇',
    ka: 'კახეთს თბილი, კონტინენტური ზაფხული აქვს — იდეალური ყურძნისთვის (საფერავი, რქაწითელი), ხორბლის, მზესუმზირისა და კურკოვანი ხილისთვის. ქვევრის მეღვინეობა მსოფლიოშია ცნობილი. 🍇',
  },
  {
    keywords: ['water', 'irrigat', 'მორწყ', 'წყal', 'რწყ'],
    en: 'Water deeply but less often, early in the morning. This pushes roots downward and keeps leaves dry to prevent disease. In hot summers, mulch the soil and consider drip irrigation to save water. 💧',
    ka: 'მორწყე ღრმად, მაგრამ იშვიათად, დილით ადრე. ეს ფესვებს ქვევით უბიძგებს და ფოთლებს მშრალად ინახავს. ცხელ ზაფხულში დააფარე მულჩი და განიხილე წვეთოვანი მორწყვა. 💧',
  },
  {
    keywords: ['aphid', 'pest', 'bug', 'insect', 'ბუგ', 'მავნებ'],
    en: 'For aphids, spray plants with water, invite ladybugs, and plant basil or marigolds nearby. A mild soap-water spray works too. Avoid chemicals during bloom to protect bees. 🐞',
    ka: 'ბუგრების წინააღმდეგ შეასხურე წყალი, მოიწვიე ჭიამაია და ახლოს დარგე რეჰანი ან ხავერდა. რბილი საპნიანი ხსნარიც გამოდგება. აყვავების დროს ქიმიკატს ერიდე ფუტკრის დასაცავად. 🐞',
  },
  {
    keywords: ['soil', 'compost', 'ნიადაგ', 'კომპოსტ'],
    en: 'Healthy soil starts with compost. Mix kitchen and garden waste, keep it moist, and turn it every couple of weeks. Rotate crops each season and test your soil pH every few years. 🪱',
    ka: 'ჯანსაღი ნიადაგი კომპოსტით იწყება. შეურიე სამზარეულოსა და ბაღის ნარჩენი, შეინარჩუნე ტენი და ყოველ ორ კვირაში მოურიე. მონაცვლეობით დათესე და შეამოწმე pH. 🪱',
  },
  {
    keywords: ['frost', 'cold', 'ყინ', 'ცივ'],
    en: 'Before a frosty night, cover tender plants with cloth at sunset to trap ground heat, and water the soil in the afternoon. Remove the covers in the morning so plants get light and air. ❄️',
    ka: 'ყინვიან ღამემდე მზის ჩასვლისას დააფარე მცენარეებს ქსოვილი და შუადღისას მორწყე ნიადაგი. დილით საფარი მოხსენი. ❄️',
  },
  {
    keywords: ['hazelnut', 'თხილ'],
    en: 'Hazelnuts do well in western Georgia. Plant several varieties for cross-pollination, keep the base weed-free, and harvest when the husks turn brown in autumn. 🌰',
    ka: 'თხილი კარგად ხარობს დასავლეთ საქართველოში. დარგე რამდენიმე ჯიში დამტვერვისთვის, ფუძე გაასუფთავე და მოიმკი შემოდგომაზე, როცა გარსი ყავისფერდება. 🌰',
  },
  {
    keywords: ['weather', 'ამინდ', 'forecast'],
    en: 'Today looks sunny and warm around 26°C with low rain chance. Good for fieldwork — just water young plants early and harvest greens before midday. ☀️',
    ka: 'დღეს მზიანი და თბილია, დაახ. 26°C, წვიმის დაბალი ალბათობით. კარგია მინდვრის სამუშაოსთვის — ნერგები დილით მორწყე. ☀️',
  },
];

const fallback = {
  en: "That's a great farming question! In general, match your crop to your region's climate, keep the soil healthy with compost, water deeply in the morning, and watch the weather. Ask me about a specific plant, pest, or region and I'll give more detail. 🌱",
  ka: 'შესანიშნავი კითხვაა! ზოგადად, შეუსაბამე კულტურა შენი რეგიონის კლიმატს, შეინარჩუნე ჯანსაღი ნიადაგი კომპოსტით, მორწყე ღრმად დილით და მიადევნე თვალი ამინდს. მკითხე კონკრეტული მცენარის, მავნებლის ან რეგიონის შესახებ. 🌱',
};

export function getAiReply(message: string, lang: Language): string {
  const lower = message.toLowerCase();
  for (const rule of rules) {
    if (rule.keywords.some((k) => lower.includes(k.toLowerCase()))) {
      return lang === 'ka' ? rule.ka : rule.en;
    }
  }
  return lang === 'ka' ? fallback.ka : fallback.en;
}
