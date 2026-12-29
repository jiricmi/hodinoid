import type { Texts } from './index';

const MONTHS = [
  'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
  'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec',
];
const WEEKDAYS = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];

export const cs: Texts = {
  month: (month, year) => `${MONTHS[month - 1]} ${year}`,
  weekday: (weekday) => WEEKDAYS[weekday]!,
  day: (weekday, date, month) => `${WEEKDAYS[weekday]} ${date}. ${month}.`,
  today: 'Dnes',
  previousMonth: 'Předchozí měsíc',
  nextMonth: 'Další měsíc',
  close: 'Zavřít',

  addEntry: 'Přidat záznam',
  description: 'Popis',
  duration: 'Doba',
  hours: 'Hodiny',
  minutes: 'Minuty',
  save: 'Uložit',

  dayInvalid: 'Takový den neexistuje.',
  dayInFuture: 'Tento den ještě nenastal.',
  descriptionMissing: 'Vyplň popis.',
  descriptionTooLong: 'Popis může mít nejvýše 100 znaků.',
  durationOutOfRange: 'Doba musí být od 0:01 do 23:59.',

  notStored: 'Změnu se nepodařilo uložit. Nic se neuložilo, zkus to znovu.',
  dataUnreadable: 'Data aplikace nejdou přečíst. Soubor zůstal beze změny.',
};
