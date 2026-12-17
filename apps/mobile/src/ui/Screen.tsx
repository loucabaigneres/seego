import type { ReactElement, ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type RefreshControlProps, type ScrollViewInstance, type ScrollViewProps } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { cn } from './cn';

/** `px-6 py-6` below, for the full-bleed blocks that cancel it. Keep both in sync. */
export const SCREEN_PADDING = 24;

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentClassName?: string;
  /** Pull-to-refresh; only with `scroll`. */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** Only with `scroll`: indices of the children that stick to the top once reached. */
  stickyHeaderIndices?: number[];
  /** Only with `scroll`. */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Only with `scroll`. */
  onScroll?: ScrollViewProps['onScroll'];
  /** Only with `scroll`: false hands vertical drags to the content (a map, say). */
  scrollEnabled?: boolean;
  /** Pinned under the content (an action bar), outside the scroll. */
  footer?: ReactNode;
}

export function Screen({
  children,
  scroll = false,
  edges = ['top', 'bottom'],
  contentClassName,
  refreshControl,
  stickyHeaderIndices,
  scrollRef,
  onScroll,
  scrollEnabled,
  footer,
}: ScreenProps) {
  const contentClasses = cn('px-6 py-6', contentClassName);

  return (
    // Android is edge-to-edge: adjustResize no longer shrinks the window, so KAV must lift the content.
    // On iOS a scroll screen relies on `automaticallyAdjustKeyboardInsets` instead: it scrolls the focused
    // field above the keyboard in window coordinates, where KAV is off by the sheet offset in modals.
    <KeyboardAvoidingView
      className="flex-1"
      behavior="padding"
      enabled={Platform.OS === 'android' || !scroll || footer != null}
    >
      <SafeAreaView edges={edges} className="flex-1 bg-background">
        {scroll ? (
          <ScrollView
            contentContainerClassName={cn('grow', contentClasses)}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
            refreshControl={refreshControl}
            stickyHeaderIndices={stickyHeaderIndices}
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={onScroll ? 16 : undefined}
            scrollEnabled={scrollEnabled}
          >
            {children}
          </ScrollView>
        ) : (
          <View className={cn('flex-1', contentClasses)}>{children}</View>
        )}
        {footer}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
