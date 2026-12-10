import { useIsFocused } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { cn } from './cn';
import { IconButton } from './IconButton';
import { XIcon } from './icons';
import { Text } from './Text';

/** Decelerates in, accelerates out: no bounce, like the system sheets. */
const OPEN_TIMING = { duration: 320, easing: Easing.out(Easing.cubic) };
const CLOSE_TIMING = { duration: 240, easing: Easing.in(Easing.cubic) };

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  /** iOS only: the modal is gone, another one (e.g. the share sheet) can now be presented. */
  onDismiss?: () => void;
  title?: string;
  /** Caption under the title. */
  subtitle?: string;
  /** Replaces the close button at the right of the title. */
  headerAction?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Sheet({
  visible,
  onClose,
  onDismiss,
  title,
  subtitle,
  headerAction,
  children,
  className,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // A Modal sits above every screen (on iOS, above screens pushed later too):
  // it steps aside while its screen is covered, and comes back with it.
  const isFocused = useIsFocused();
  const isShown = visible && isFocused;
  // Stays mounted while the closing animation plays, then the modal goes away.
  const [isMounted, setIsMounted] = useState(isShown);
  /** 0 hidden, 1 open: drives both the backdrop and the sheet. */
  const progress = useSharedValue(0);
  if (isShown && !isMounted) setIsMounted(true);

  useEffect(() => {
    if (isShown) {
      progress.set(withTiming(1, OPEN_TIMING));
    } else {
      progress.set(
        withTiming(0, CLOSE_TIMING, (finished) => {
          if (finished) scheduleOnRN(setIsMounted, false);
        }),
      );
    }
  }, [isShown, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * height }],
  }));

  return (
    <Modal
      visible={isMounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={onDismiss}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Animated.View style={backdropStyle} className="absolute inset-0 bg-scrim">
        <Pressable role="button" aria-label="Fermer" onPress={onClose} className="flex-1" />
      </Animated.View>
      {/* A modal window is not resized by the keyboard: lift the sheet above it (e.g. a code input). */}
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 justify-end"
        pointerEvents="box-none"
      >
        <Animated.View
          className={cn('max-h-[92%] rounded-t-sheet bg-background px-6 pt-3', className)}
          style={[{ paddingBottom: insets.bottom + 16 }, sheetStyle]}
        >
          <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-surface" />
          {title && (
            <View className="mb-4 flex-row items-start gap-3">
              <View className="flex-1 gap-1">
                <Text variant="section" role="heading">
                  {title}
                </Text>
                {subtitle && <Text variant="caption">{subtitle}</Text>}
              </View>
              {headerAction ?? (
                <IconButton
                  label="Fermer"
                  icon={XIcon}
                  onPress={onClose}
                  className="-mr-2.5 -mt-1.5"
                />
              )}
            </View>
          )}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
