import { Region } from '@/types';

export const regions: Region[] = [
  {
    id: 'kakheti',
    name: 'Kakheti',
    nameKa: 'კახეთი',
    emoji: '🍇',
    capital: 'Telavi',
    climate: 'Continental, warm summers',
    climateKa: 'კონტინენტური, თბილი ზაფხული',
    specialty: 'Wine & viticulture',
    specialtyKa: 'ღვინო და მევენახეობა',
    color: '#7C3AED',
    description:
      "Georgia's premier wine region, home to Saperavi and Rkatsiteli grapes and the qvevri winemaking tradition.",
    descriptionKa:
      'საქართველოს მთავარი მეღვინეობის რეგიონი — საფერავის, რქაწითელისა და ქვევრის ტრადიციის სამშობლო.',
    crops: ['Grapes', 'Wheat', 'Sunflower', 'Stone fruit'],
    cropsKa: ['ყურძენი', 'ხორბალი', 'მზესუმზირა', 'კურკოვანი ხილი'],
  },
  {
    id: 'imereti',
    name: 'Imereti',
    nameKa: 'იმერეთი',
    emoji: '🌽',
    capital: 'Kutaisi',
    climate: 'Humid subtropical',
    climateKa: 'ნოტიო სუბტროპიკული',
    specialty: 'Maize, greens & wine',
    specialtyKa: 'სიმინდი, მწვანილი და ღვინო',
    color: '#16A34A',
    description:
      'A lush central region known for fertile valleys, maize fields and the famous Imeruli cheese.',
    descriptionKa:
      'მწვანე ცენტრალური რეგიონი — ნაყოფიერი ხეობებით, სიმინდის ყანებითა და იმერული ყველით.',
    crops: ['Maize', 'Beans', 'Grapes', 'Vegetables'],
    cropsKa: ['სიმინდი', 'ლობიო', 'ყურძენი', 'ბოსტნეული'],
  },
  {
    id: 'adjara',
    name: 'Adjara',
    nameKa: 'აჭარა',
    emoji: '🍊',
    capital: 'Batumi',
    climate: 'Warm, very humid coast',
    climateKa: 'თბილი, ძალიან ნოტიო სანაპირო',
    specialty: 'Citrus & tea',
    specialtyKa: 'ციტრუსი და ჩაი',
    color: '#F59E0B',
    description:
      'The Black Sea coast with the wettest climate in Georgia — ideal for tea, citrus and laurel.',
    descriptionKa:
      'შავიზღვისპირეთი საქართველოს ყველაზე ნოტიო კლიმატით — იდეალური ჩაის, ციტრუსისა და დაფნისთვის.',
    crops: ['Mandarin', 'Tea', 'Laurel', 'Kiwi'],
    cropsKa: ['მანდარინი', 'ჩაი', 'დაფნა', 'კივი'],
  },
  {
    id: 'samegrelo',
    name: 'Samegrelo',
    nameKa: 'სამეგრელო',
    emoji: '🌰',
    capital: 'Zugdidi',
    climate: 'Humid subtropical',
    climateKa: 'ნოტიო სუბტროპიკული',
    specialty: 'Hazelnuts',
    specialtyKa: 'თხილი',
    color: '#B45309',
    description:
      'Western lowlands that lead the country in hazelnut production and spicy Megrelian cuisine.',
    descriptionKa:
      'დასავლეთის დაბლობი, რომელიც ლიდერობს თხილის წარმოებაში და ცნობილია ცხარე მეგრული სამზარეულოთი.',
    crops: ['Hazelnut', 'Maize', 'Citrus', 'Tea'],
    cropsKa: ['თხილი', 'სიმინდი', 'ციტრუსი', 'ჩაი'],
  },
  {
    id: 'kartli',
    name: 'Shida Kartli',
    nameKa: 'შიდა ქართლი',
    emoji: '🍎',
    capital: 'Gori',
    climate: 'Dry continental',
    climateKa: 'მშრალი კონტინენტური',
    specialty: 'Orchards & vegetables',
    specialtyKa: 'ხეხილი და ბოსტნეული',
    color: '#DC2626',
    description:
      'A sunny central plain famous for apples, peaches and the rich orchards of the Mtkvari valley.',
    descriptionKa:
      'მზიანი ცენტრალური ვაკე, ცნობილი ვაშლით, ატმითა და მტკვრის ხეობის მდიდარი ბაღებით.',
    crops: ['Apple', 'Peach', 'Tomato', 'Wheat'],
    cropsKa: ['ვაშლი', 'ატამი', 'პომიდორი', 'ხორბალი'],
  },
  {
    id: 'guria',
    name: 'Guria',
    nameKa: 'გურია',
    emoji: '🍵',
    capital: 'Ozurgeti',
    climate: 'Humid subtropical',
    climateKa: 'ნოტიო სუბტროპიკული',
    specialty: 'Tea & hazelnut',
    specialtyKa: 'ჩაი და თხილი',
    color: '#0D9488',
    description:
      'A small green region with a tea-growing heritage and rolling subtropical hills.',
    descriptionKa:
      'პატარა მწვანე რეგიონი ჩაის მოყვანის ტრადიციითა და სუბტროპიკული გორაკებით.',
    crops: ['Tea', 'Hazelnut', 'Citrus', 'Maize'],
    cropsKa: ['ჩაი', 'თხილი', 'ციტრუსი', 'სიმინდი'],
  },
  {
    id: 'samtskhe',
    name: 'Samtskhe-Javakheti',
    nameKa: 'სამცხე-ჯავახეთი',
    emoji: '🥔',
    capital: 'Akhaltsikhe',
    climate: 'Cool highland',
    climateKa: 'გრილი მთიანი',
    specialty: 'Potatoes & grain',
    specialtyKa: 'კარტოფილი და მარცვალი',
    color: '#65A30D',
    description:
      'A high volcanic plateau with cold winters, known for potatoes, cereals and livestock.',
    descriptionKa:
      'მაღალი ვულკანური პლატო ცივი ზამთრით — ცნობილია კარტოფილით, მარცვლეულითა და მესაქონლეობით.',
    crops: ['Potato', 'Barley', 'Wheat', 'Hay'],
    cropsKa: ['კარტოფილი', 'ქერი', 'ხორბალი', 'თივა'],
  },
  {
    id: 'racha',
    name: 'Racha',
    nameKa: 'რაჭა',
    emoji: '🥩',
    capital: 'Ambrolauri',
    climate: 'Mild mountain',
    climateKa: 'რბილი მთის',
    specialty: 'Khvanchkara wine & ham',
    specialtyKa: 'ხვანჭკარა და ლორი',
    color: '#9333EA',
    description:
      'A mountain region famous for the semi-sweet Khvanchkara wine and traditional cured ham.',
    descriptionKa:
      'მთიანი რეგიონი, ცნობილი ნახევრად ტკბილი ხვანჭკარათი და ტრადიციული ლორით.',
    crops: ['Grapes', 'Beans', 'Maize', 'Fruit'],
    cropsKa: ['ყურძენი', 'ლობიო', 'სიმინდი', 'ხილი'],
  },
];

export const getRegion = (id?: string) => regions.find((r) => r.id === id);
