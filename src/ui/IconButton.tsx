import { type ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon } from './Icon';

type Props = {
  icon: ComponentProps<typeof Icon>['name'];
  color: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
};

export const IconButton = ({ icon, color, label, disabled = false, onPress }: Props) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    disabled={disabled}
    onPress={onPress}
    style={[styles.button, disabled && styles.disabled]}>
    <Icon name={icon} color={color} />
  </Pressable>
);

const styles = StyleSheet.create({
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.25 },
});
