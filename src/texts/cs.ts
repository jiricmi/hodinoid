import type { Texts } from './index';

const MONTHS = [
  'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
  'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec',
];
const CURRENCIES = { CZK: 'Kč', EUR: '€', USD: 'US$' };
const WEEKDAYS = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'];

export const cs: Texts = {
  month: (month, year) => `${MONTHS[month - 1]} ${year}`,
  weekday: (weekday) => WEEKDAYS[weekday]!,
  day: (weekday, date, month) => `${WEEKDAYS[weekday]} ${date}. ${month}.`,
  today: 'Dnes',
  yesterday: 'Včera',
  otherDay: 'Jiný den',
  previousMonth: 'Předchozí měsíc',
  nextMonth: 'Další měsíc',
  months: 'Měsíce',
  close: 'Zavřít',
  yes: 'Ano',
  no: 'Ne',

  pickBackupFolder: 'Vyber složku pro zálohu',
  backupExplained: 'Hodinoid do ní po každé změně uloží kopii všech dat.',
  pickFolder: 'Vybrat složku',
  notNow: 'Teď ne',
  backupIsOff: 'Záloha je vypnutá',
  backupFailed: (last) =>
    last ? `Záloha selhala, naposledy ${last}` : 'Záloha selhala, v této složce zatím žádná není',
  tryAgain: 'Zkusit znovu',
  pickAnotherFolder: 'Vybrat jinou složku',
  holdsBackup: 'V této složce už nějaká záloha je. Zůstala beze změny, vyber jinou složku.',
  unreachable: 'Složku se nepodařilo přečíst. Zkus to znovu nebo vyber jinou.',

  settings: 'Nastavení',
  backup: 'Záloha',
  backupState_on: 'V pořádku',
  backupState_off: 'Vypnutá',
  backupState_failed: 'Selhala',
  lastBackup: (last) => `Naposledy zálohováno ${last}`,
  noBackupYet: 'Zatím nic nezálohováno',
  changeFolder: 'Změnit složku',
  currency: 'Měna',
  timesheetHeader: 'Hlavička výkazu',
  noValue: '—',
  timesheetHeaderTooLong: 'Hlavička výkazu může mít nejvýše 2 řádky.',
  timeStep: 'Krok času',
  timeStepOf: (minutes) => `${minutes} min`,
  language: 'Jazyk',
  languageName: 'Čeština',

  addEntry: 'Přidat záznam',
  newEntry: 'Nový záznam',
  editEntry: 'Upravit záznam',
  description: 'Popis',
  time: 'Čas',
  fromTo: 'Od – do',
  durationOnly: 'Jen doba',
  start: 'Začátek',
  end: 'Konec',
  duration: 'Doba',
  hours: 'Hodiny',
  minutes: 'Minuty',
  save: 'Uložit',
  delete: 'Smazat',
  cancel: 'Zrušit',
  deleteEntry: 'Smazat tento záznam?',
  overnight: (endDay, end, day) => `Končí ${endDay} v ${end}, počítá se ke dni ${day}`,
  overlapping: 'překrývá se',
  overlaps: 'Překrývá se s (uložit jde i tak):',

  dayInvalid: 'Takový den neexistuje.',
  dayInFuture: 'Tento den ještě nenastal.',
  descriptionMissing: 'Vyplň popis.',
  descriptionTooLong: 'Popis může mít nejvýše 100 znaků.',
  timeInvalid: 'Takový čas neexistuje.',
  endEqualsStart: 'Konec je stejný jako začátek.',
  durationOutOfRange: 'Doba musí být od 0:01 do 23:59.',

  decimal: (whole, fraction) => `${whole.join('\u00a0')},${fraction}`,
  money: (amount, currency) => `${amount}\u00a0${CURRENCIES[currency]}`,
  perHour: (currency) => `${CURRENCIES[currency]}/h`,

  timesheetTitle: 'Výkaz práce',
  timesheetFile: (month) => `vykaz-${month}.pdf`,
  date: 'Datum',
  range: 'Od–do',
  totalDuration: 'Doba celkem',
  amountToInvoice: 'Částka k fakturaci',

  timesheet: 'Výkaz',
  timesheetOf: (month) => `Výkaz: ${month}`,
  hourlyRate: 'Hodinová sazba',
  enterRate: 'Zadat sazbu',
  hourlyRateInvalid: 'Zadej číslo větší než 0, nejvýše na 2 desetinná místa.',

  invoiced: 'Vyfakturováno',
  saveInvoiced: (count) =>
    count > 1
      ? 'Tyto měsíce jsou vyfakturované, přesto uložit?'
      : 'Tento měsíc je vyfakturovaný, přesto uložit?',
  monthInvoiced: 'Tento měsíc je vyfakturovaný.',

  sharePdf: 'Sdílet PDF',
  notShared: 'PDF se nepodařilo sdílet, zkus to znovu.',

  notStored: 'Změnu se nepodařilo uložit. Nic se neuložilo, zkus to znovu.',
  dataUnreadable: 'Data aplikace nejdou přečíst. Soubor zůstal beze změny.',
};
