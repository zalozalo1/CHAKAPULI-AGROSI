import { Post } from '@/types';

const HOUR = 1000 * 60 * 60;
const now = Date.now();

export const feedSeed: Post[] = [
  {
    id: 'p1',
    author: 'Nino Beridze',
    region: 'Kakheti',
    emoji: '🍇',
    text: 'First buds are showing on the Saperavi vines today. Spring came early this year — already thinking about how to plan the green pruning. Anyone else seeing fast growth?',
    textKa:
      'დღეს საფერავის ვაზზე პირველი კვირტები გამოჩნდა. გაზაფხული წელს ადრე მოვიდა — უკვე ვფიქრობ მწვანე გასხვლის დაგეგმვაზე. სხვებსაც ხომ არ შეგინიშნავთ სწრაფი ზრდა?',
    likes: 24,
    reactions: { like: 18, love: 4, care: 2 },
    comments: [
      { id: 'c1a', author: 'Davit Tsiklauri', text: 'Same here in Kartli — buds are two weeks ahead of last year.', createdAt: now - HOUR * 1.5 },
      { id: 'c1b', author: 'Mariam Lomidze', text: 'Watch the late frost though, it can still bite this time of year.', createdAt: now - HOUR * 1 },
    ],
    createdAt: now - HOUR * 2,
  },
  {
    id: 'p2',
    author: 'Giorgi Kapanadze',
    region: 'Samegrelo',
    emoji: '🌰',
    text: 'Reminder for the hazelnut growers: keep an eye out for the brown marmorated stink bug this week. I set up a few pheromone traps and already caught a couple. Stay alert! 🐞',
    textKa:
      'შეხსენება მეთხილეებს: ამ კვირაში თვალი ადევნეთ მავნე ბაღლინჯოს. რამდენიმე ფერომონის ხაფანგი დავდგი და უკვე დავიჭირე. ფხიზლად იყავით! 🐞',
    likes: 41,
    reactions: { like: 25, love: 7, laugh: 2, care: 7 },
    comments: [
      { id: 'c2a', author: 'Nino Beridze', text: 'Thanks for the heads up! Where did you get the traps?', createdAt: now - HOUR * 6 },
    ],
    createdAt: now - HOUR * 7,
  },
  {
    id: 'p3',
    author: 'Mariam Lomidze',
    region: 'Imereti',
    emoji: '🍅',
    text: 'My first batch of tomato seedlings is finally in the ground 🌱 Used the drip line tip from this community and the soil holds moisture so much better now. Thank you all!',
    textKa:
      'ჩემი პირველი პომიდვრის ნერგები საბოლოოდ მიწაშია 🌱 გამოვიყენე ამ საზოგადოების რჩევა წვეთოვან მორწყვაზე და ნიადაგი ტენს ბევრად უკეთ იჭერს. გმადლობთ ყველას!',
    likes: 58,
    reactions: { like: 34, love: 16, care: 5, wow: 3 },
    comments: [
      { id: 'c3a', author: 'Giorgi Kapanadze', text: 'Looking great! Mulch around them to keep the moisture even longer.', createdAt: now - HOUR * 24 },
      { id: 'c3b', author: 'Davit Tsiklauri', text: 'Which variety did you plant?', createdAt: now - HOUR * 20 },
    ],
    createdAt: now - HOUR * 26,
  },
  {
    id: 'p4',
    author: 'Davit Tsiklauri',
    region: 'Shida Kartli',
    emoji: '🍎',
    text: 'Apple blossom is at full peak in the orchard. Bees everywhere. If the weather holds for another week we are looking at a very strong fruit set this season.',
    textKa:
      'ბაღში ვაშლის ყვავილობა პიკზეა. ფუტკრები ყველგან. თუ ამინდი კიდევ ერთ კვირას გაუძლებს, წელს ძალიან კარგი მოსავალი გვექნება.',
    likes: 33,
    reactions: { like: 21, love: 9, wow: 3 },
    comments: [],
    createdAt: now - HOUR * 50,
  },
];
