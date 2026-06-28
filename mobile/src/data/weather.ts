import { Weather } from '@/types';

export const weather: Weather = {
  location: 'Telavi, Kakheti',
  locationKa: 'თელავი, კახეთი',
  temp: 26,
  condition: 'Sunny',
  conditionKa: 'მზიანი',
  emoji: '☀️',
  humidity: 48,
  wind: 9,
  rainChance: 10,
  advice:
    'Great day for fieldwork. Water young plants early and harvest leafy greens before the afternoon heat.',
  adviceKa:
    'შესანიშნავი დღეა მინდვრის სამუშაოსთვის. ნერგები დილით მორწყე და ფოთლოვანი მწვანილი შუადღემდე მოკრიფე.',
  forecast: [
    { day: 'Wed', dayKa: 'ოთხ', emoji: '☀️', high: 27, low: 16 },
    { day: 'Thu', dayKa: 'ხუთ', emoji: '⛅', high: 26, low: 15 },
    { day: 'Fri', dayKa: 'პარ', emoji: '🌦️', high: 23, low: 14 },
    { day: 'Sat', dayKa: 'შაბ', emoji: '🌧️', high: 21, low: 13 },
    { day: 'Sun', dayKa: 'კვ', emoji: '⛅', high: 24, low: 15 },
  ],
};
