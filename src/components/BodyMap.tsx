import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { sameFeltRegion, type BodyLateralSide, type BodyView, type FeltRegion } from '../domain/bodyRegionConcern';
import type { MuscleId } from '../domain/exerciseDiscovery';

export type BodySide = BodyView;

interface BodyMapProps {
  readonly side: BodySide;
  readonly selected: MuscleId | null;
  readonly selectedRegions?: readonly FeltRegion[];
  readonly onSelect: (muscle: MuscleId, lateralSide: BodyLateralSide) => void;
}

const base = '#254338';
const outline = '#608575';
const region = '#447760';
const selectedRegion = '#64E3A2';

export function BodyMap({ side, selected, selectedRegions = [], onSelect }: BodyMapProps) {
  const paint = (muscle: MuscleId, lateralSide: BodyLateralSide) => ({
    fill: selected === muscle || selectedRegions.some((item) => sameFeltRegion(item, { muscle, side: lateralSide, view: side }))
      ? selectedRegion : region,
    onPress: () => onSelect(muscle, lateralSide),
  });
  return (
    <Svg width="100%" height={420} viewBox="0 0 220 380" accessibilityLabel={`${side} body map`}>
      <Circle cx={110} cy={34} r={23} fill={base} stroke={outline} strokeWidth={2} />
      <Path d="M99 55 L121 55 L131 69 L150 73 L177 91 L188 157 L171 162 L157 116 L153 166 L147 211 L139 297 L132 365 L111 365 L109 280 L108 212 L105 280 L102 365 L81 365 L73 297 L67 211 L61 166 L63 116 L49 162 L32 157 L43 91 L70 73 L89 69 Z" fill={base} stroke={outline} strokeWidth={2} />
      {side === 'front' ? (
        <G>
          <Ellipse cx={110} cy={104} rx={40} ry={25} {...paint('chest', 'center')} />
          <Ellipse cx={67} cy={87} rx={18} ry={17} {...paint('shoulders', 'right')} />
          <Ellipse cx={153} cy={87} rx={18} ry={17} {...paint('shoulders', 'left')} />
          <Rect x={39} y={111} width={24} height={50} rx={12} {...paint('biceps', 'right')} />
          <Rect x={157} y={111} width={24} height={50} rx={12} {...paint('biceps', 'left')} />
          <Rect x={74} y={211} width={31} height={79} rx={15} {...paint('quads', 'right')} />
          <Rect x={115} y={211} width={31} height={79} rx={15} {...paint('quads', 'left')} />
        </G>
      ) : (
        <G>
          <Ellipse cx={67} cy={87} rx={18} ry={17} {...paint('shoulders', 'left')} />
          <Ellipse cx={153} cy={87} rx={18} ry={17} {...paint('shoulders', 'right')} />
          <Path d="M77 105 Q110 89 143 105 L137 158 Q110 178 83 158 Z" {...paint('lats', 'center')} />
          <Path d="M86 161 Q110 175 134 161 L130 187 Q110 195 90 187 Z" {...paint('lower_back', 'center')} />
          <Rect x={39} y={111} width={24} height={50} rx={12} {...paint('triceps', 'left')} />
          <Rect x={157} y={111} width={24} height={50} rx={12} {...paint('triceps', 'right')} />
          <Ellipse cx={110} cy={193} rx={38} ry={23} {...paint('glutes', 'center')} />
          <Rect x={74} y={218} width={31} height={72} rx={15} {...paint('hamstrings', 'left')} />
          <Rect x={115} y={218} width={31} height={72} rx={15} {...paint('hamstrings', 'right')} />
        </G>
      )}
      <Rect x={79} y={304} width={24} height={52} rx={12} {...paint('calves', side === 'front' ? 'right' : 'left')} />
      <Rect x={117} y={304} width={24} height={52} rx={12} {...paint('calves', side === 'front' ? 'left' : 'right')} />
    </Svg>
  );
}
