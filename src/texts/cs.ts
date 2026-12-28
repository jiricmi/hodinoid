import type { Texts } from './index';

export const cs: Texts = {
  today: 'Dnes',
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
