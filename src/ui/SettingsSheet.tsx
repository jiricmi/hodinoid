import { type ComponentProps, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { appVersion } from '../adapters/version';
import type { Currency, Language, Settings } from '../core';
import { texts } from '../texts';
import { useApp, useTexts } from './AppContext';
import { BackupRow } from './BackupRow';
import { BottomSheet } from './BottomSheet';
import { ErrorText } from './ErrorText';
import { FoldingRow } from './FoldingRow';
import { Segments } from './Segments';
import { fonts, useColors } from './theme';
import { TimesheetHeaderRow } from './TimesheetHeaderRow';

const CURRENCIES: Currency[] = ['CZK', 'EUR', 'USD'];
const TIME_STEPS: Settings['timeStep'][] = [1, 5, 15];
const LANGUAGES: Language[] = ['cs', 'en'];

/** The rows go in the order of the spec's Settings table (#12) */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const t = useTexts();
  const colors = useColors();

  return (
    <BottomSheet title={t.settings} onClose={onClose}>
      <BackupRow />
      <ChoiceRow
        icon="coins"
        label={t.currency}
        setting="currency"
        options={CURRENCIES.map((value) => ({ value, text: value }))}
      />
      <TimesheetHeaderRow />
      <ChoiceRow
        icon="clock"
        label={t.timeStep}
        setting="timeStep"
        options={TIME_STEPS.map((value) => ({ value, text: t.timeStepOf(value) }))}
      />
      <ChoiceRow
        icon="globe"
        label={t.language}
        setting="language"
        options={LANGUAGES.map((value) => ({ value, text: texts[value].languageName }))}
      />
      <Text selectable style={[styles.version, { color: colors.muted }]}>
        {appVersion()}
      </Text>
    </BottomSheet>
  );
}

type ChoiceRowProps<K extends keyof Settings> = {
  icon: ComponentProps<typeof FoldingRow>['icon'];
  label: string;
  setting: K;
  options: { value: Settings[K]; text: string }[];
};

/** A setting with a few values, stored on tap */
function ChoiceRow<K extends keyof Settings>({ icon, label, setting, options }: ChoiceRowProps<K>) {
  const app = useApp();
  const t = useTexts();
  const [notStored, setNotStored] = useState(false);
  const selected = app.settings()[setting];

  async function select(value: Settings[K]) {
    setNotStored(false);
    if (value === selected) return;
    const result = await app.changeSettings({ [setting]: value });
    setNotStored(!result.ok);
  }

  return (
    <FoldingRow
      icon={icon}
      label={label}
      value={options.find(({ value }) => value === selected)?.text ?? ''}>
      <Segments options={options} selected={selected} onSelect={select} />
      {notStored && <ErrorText text={t.notStored} />}
    </FoldingRow>
  );
}

const styles = StyleSheet.create({
  version: { ...fonts.running, fontSize: 14, textAlign: 'center', marginTop: 16 },
});
