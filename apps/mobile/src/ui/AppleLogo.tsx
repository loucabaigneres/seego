import Svg, { Path } from 'react-native-svg';

/** Apple's logo, white for the black "Continuer avec Apple" button its guidelines require. */
export function AppleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={(size * 17) / 20} height={size} viewBox="0 0 17 20" aria-hidden>
      <Path
        fill="white"
        d="M14.2 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.7 4.8 2 5.8 1.1 7.4c-1.9 3.3-.5 8.1 1.3 10.8.9 1.3 1.9 2.7 3.3 2.7 1.3-.1 1.8-.9 3.4-.9 1.6 0 2 .9 3.4.8 1.4 0 2.3-1.3 3.2-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.8-1.1-2.9-4.6zM11.6 3c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.2 1.1.1 2.3-.6 3-1.5z"
      />
    </Svg>
  );
}
