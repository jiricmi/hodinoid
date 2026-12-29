import Svg, { Path } from 'react-native-svg';

/** From Lucide (lucide.dev, ISC licence), 24 × 24 */
const PATHS = {
  left: 'm15 18-6-6 6-6',
  right: 'm9 18 6-6-6-6',
  plus: 'M5 12h14M12 5v14',
  trash: 'M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2',
  close: 'M18 6 6 18M6 6l12 12',
};

type Props = { name: keyof typeof PATHS; color: string; size?: number };

export const Icon = ({ name, color, size = 24 }: Props) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d={PATHS[name]}
      stroke={color}
      strokeWidth={2.6}
      strokeLinecap="butt"
      strokeLinejoin="miter"
    />
  </Svg>
);
