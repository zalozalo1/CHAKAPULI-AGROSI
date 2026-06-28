import { Plant } from '@/types';

export const plants: Plant[] = [
  {
    id: 'grapevine',
    name: 'Grapevine',
    nameKa: 'ვაზი',
    emoji: '🍇',
    category: 'Fruit',
    season: 'Spring – Autumn',
    seasonKa: 'გაზაფხული – შემოდგომა',
    difficulty: 'medium',
    water: 'Moderate',
    sunlight: 'Full sun',
    color: '#7C5CFF',
    description:
      'Georgia is the cradle of wine with over 8,000 years of viticulture. Grapevines thrive in Kakheti and across the country.',
    descriptionKa:
      'საქართველო ღვინის სამშობლოა, 8000-წლიანი მევენახეობის ისტორიით. ვაზი კარგად ხარობს კახეთსა და მთელ ქვეყანაში.',
    tips: [
      'Prune in late winter before buds swell.',
      'Train vines on trellises for airflow.',
      'Watch for mildew in humid weeks.',
    ],
    tipsKa: [
      'გაასხლავე ზამთრის ბოლოს, კვირტების გაშლამდე.',
      'ვაზი შპალერზე გაუყვანე ჰაერის მიმოცვლისთვის.',
      'ნოტიო კვირებში მიადევნე თვალი ნაცარს.',
    ],
  },
  {
    id: 'hazelnut',
    name: 'Hazelnut',
    nameKa: 'თხილი',
    emoji: '🌰',
    category: 'Nut',
    season: 'Autumn harvest',
    seasonKa: 'შემოდგომის მოსავალი',
    difficulty: 'easy',
    water: 'Moderate',
    sunlight: 'Full / partial sun',
    color: '#C98A3B',
    description:
      'Hazelnuts are a key export crop of western Georgia, especially Samegrelo and Guria.',
    descriptionKa:
      'თხილი დასავლეთ საქართველოს, განსაკუთრებით სამეგრელოსა და გურიის, მთავარი საექსპორტო კულტურაა.',
    tips: [
      'Plant several varieties for cross-pollination.',
      'Keep the base clear of weeds.',
      'Harvest when husks turn brown.',
    ],
    tipsKa: [
      'დარგე რამდენიმე ჯიში ჯვარედინი დამტვერვისთვის.',
      'ფუძე სარეველებისგან გაასუფთავე.',
      'მოიმკი, როცა გარსი ყავისფერდება.',
    ],
  },
  {
    id: 'tea',
    name: 'Tea',
    nameKa: 'ჩაი',
    emoji: '🍵',
    category: 'Beverage crop',
    season: 'Spring – Summer',
    seasonKa: 'გაზაფხული – ზაფხული',
    difficulty: 'medium',
    water: 'High',
    sunlight: 'Partial sun',
    color: '#2FA36B',
    description:
      'The humid subtropical west — Adjara and Guria — is famous for Georgian tea plantations.',
    descriptionKa:
      'ნოტიო სუბტროპიკული დასავლეთი — აჭარა და გურია — ცნობილია ქართული ჩაის პლანტაციებით.',
    tips: [
      'Pick the top two leaves and a bud.',
      'Acidic soil keeps bushes healthy.',
      'Shade young plants in their first year.',
    ],
    tipsKa: [
      'მოკრიფე ზედა ორი ფოთოლი და კვირტი.',
      'მჟავე ნიადაგი ბუჩქებს ჯანმრთელად ინახავს.',
      'პირველ წელს ახალგაზრდა მცენარეებს ჩრდილი დაუყენე.',
    ],
  },
  {
    id: 'citrus',
    name: 'Citrus',
    nameKa: 'ციტრუსი',
    emoji: '🍊',
    category: 'Fruit',
    season: 'Autumn – Winter',
    seasonKa: 'შემოდგომა – ზამთარი',
    difficulty: 'medium',
    water: 'Moderate',
    sunlight: 'Full sun',
    color: '#F39C12',
    description:
      'Mandarins, oranges and lemons grow along the warm Black Sea coast of Adjara.',
    descriptionKa:
      'მანდარინი, ფორთოხალი და ლიმონი ხარობს აჭარის თბილ შავიზღვისპირეთში.',
    tips: [
      'Protect from frost with covers.',
      'Feed with nitrogen in spring.',
      'Harvest mandarins from November.',
    ],
    tipsKa: [
      'ყინვისგან დაიცავი საფარით.',
      'გაზაფხულზე გამოკვებე აზოტით.',
      'მანდარინი ნოემბრიდან მოიმკი.',
    ],
  },
  {
    id: 'wheat',
    name: 'Wheat',
    nameKa: 'ხორბალი',
    emoji: '🌾',
    category: 'Grain',
    season: 'Autumn sow – Summer reap',
    seasonKa: 'შემოდგომა – ზაფხული',
    difficulty: 'easy',
    water: 'Low',
    sunlight: 'Full sun',
    color: '#D4A017',
    description:
      'Ancient Georgian wheat varieties like Dika and Zanduri grow on the plains of Kartli and Javakheti.',
    descriptionKa:
      'ძველი ქართული ხორბლის ჯიშები — დიკა და ზანდური — ხარობს ქართლისა და ჯავახეთის ვაკეებზე.',
    tips: [
      'Sow in autumn for a strong root system.',
      'Rotate with legumes to enrich soil.',
      'Reap when stalks are golden and dry.',
    ],
    tipsKa: [
      'დათესე შემოდგომაზე ძლიერი ფესვებისთვის.',
      'მონაცვლეობით დათესე პარკოსნებთან.',
      'მოიმკი, როცა ღერო ოქროსფერი და მშრალია.',
    ],
  },
  {
    id: 'tomato',
    name: 'Tomato',
    nameKa: 'პომიდორი',
    emoji: '🍅',
    category: 'Vegetable',
    season: 'Late spring – Summer',
    seasonKa: 'გაზაფხულის ბოლო – ზაფხული',
    difficulty: 'easy',
    water: 'Regular',
    sunlight: 'Full sun',
    color: '#E74C3C',
    description:
      'A garden staple across Georgia, perfect for fresh salads and homemade sauces.',
    descriptionKa:
      'ბაღის ფავორიტი მთელ საქართველოში, იდეალური სალათისა და სახლის საწებლისთვის.',
    tips: [
      'Stake plants to support heavy fruit.',
      'Water at the base, not the leaves.',
      'Remove side shoots for bigger fruit.',
    ],
    tipsKa: [
      'მცენარეს სარი დაუყენე მძიმე ნაყოფისთვის.',
      'მორწყე ფუძესთან, არა ფოთლებზე.',
      'მოაშორე გვერდითი ყლორტები მსხვილი ნაყოფისთვის.',
    ],
  },
  {
    id: 'maize',
    name: 'Maize',
    nameKa: 'სიმინდი',
    emoji: '🌽',
    category: 'Grain',
    season: 'Spring – Autumn',
    seasonKa: 'გაზაფხული – შემოდგომა',
    difficulty: 'easy',
    water: 'Regular',
    sunlight: 'Full sun',
    color: '#F1C40F',
    description:
      'Maize is the heart of western Georgian cuisine — the base of mchadi and ghomi.',
    descriptionKa:
      'სიმინდი დასავლეთ საქართველოს სამზარეულოს გულია — მჭადისა და ღომის საფუძველი.',
    tips: [
      'Sow in blocks for good pollination.',
      'Hill soil around stalks for stability.',
      'Harvest when kernels are milky-firm.',
    ],
    tipsKa: [
      'დათესე ბლოკებად კარგი დამტვერვისთვის.',
      'ღეროებთან მიწა შემოაყარე სიმყარისთვის.',
      'მოიმკი, როცა მარცვალი რძისფერია.',
    ],
  },
  {
    id: 'blueberry',
    name: 'Blueberry',
    nameKa: 'მოცვი',
    emoji: '🫐',
    category: 'Berry',
    season: 'Summer',
    seasonKa: 'ზაფხული',
    difficulty: 'hard',
    water: 'High',
    sunlight: 'Full sun',
    color: '#3F6FD1',
    description:
      'A fast-growing export berry, increasingly cultivated in western Georgian lowlands.',
    descriptionKa:
      'სწრაფად მზარდი საექსპორტო კენკრა, რომელსაც სულ უფრო მეტად აშენებენ დასავლეთ საქართველოში.',
    tips: [
      'Needs acidic soil (pH 4.5–5.5).',
      'Mulch with pine bark to keep moisture.',
      'Net the bushes against birds.',
    ],
    tipsKa: [
      'სჭირდება მჟავე ნიადაგი (pH 4.5–5.5).',
      'დააფარე ფიჭვის ქერქი ტენის შესანარჩუნებლად.',
      'ბუჩქები ბადით დაიცავი ფრინველებისგან.',
    ],
  },
];

export const getPlant = (id?: string) => plants.find((p) => p.id === id);
