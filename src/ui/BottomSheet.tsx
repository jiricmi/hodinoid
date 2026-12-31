import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTexts } from './AppContext';
import { IconButton } from './IconButton';
import { fonts, useColors } from './theme';

/** On each side of the content */
export const SHEET_PADDING = 16;

type Props = { title: string; onClose: () => void; children: ReactNode };

/** Render it to open it. Back, the cross and a tap outside call `onClose`. */
export function BottomSheet({ title, onClose, children }: Props) {
  const t = useTexts();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      {/* The one in Root doesn't reach into a Modal */}
      <GestureHandlerRootView>
        <KeyboardAvoidingView behavior="padding" style={[styles.screen, { paddingTop: insets.top }]}>
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={onClose}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
          />
          <View
            style={[styles.sheet, { backgroundColor: colors.background, borderColor: colors.accent }]}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
                {title}
              </Text>
              <IconButton icon="close" color={colors.text} label={t.close} onPress={onClose} />
            </View>
            <ScrollView
              style={styles.body}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  sheet: { flexShrink: 1, borderTopWidth: 4 },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4, paddingTop: 8 },
  title: { ...fonts.condensed, flex: 1, fontSize: 30, fontWeight: '700' },
  body: { flexGrow: 0 },
  content: { paddingHorizontal: SHEET_PADDING },
});
