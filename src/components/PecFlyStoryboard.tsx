import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';

import { frameIndexForProgress, nextFrameIndex, pecFlyFrames, type PecFlyFrameIndex } from '../domain/pecFlyStoryboard';

export function PecFlyStoryboard() {
  const [frameIndex, setFrameIndex] = useState<PecFlyFrameIndex>(0);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const stageWidth = useRef(1);
  const frameIndexRef = useRef<PecFlyFrameIndex>(0);
  const frame = pecFlyFrames[frameIndex];

  function selectFrame(index: PecFlyFrameIndex) {
    if (frameIndexRef.current === index) return;
    frameIndexRef.current = index;
    setFrameIndex(index);
    if (vibrationEnabled) Vibration.vibrate(8);
  }

  function selectAt(x: number) {
    selectFrame(frameIndexForProgress(x / stageWidth.current));
  }

  return (
    <View>
      <View
        style={styles.stage}
        onLayout={(event) => { stageWidth.current = event.nativeEvent.layout.width; }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => selectAt(event.nativeEvent.locationX)}
        onResponderMove={(event) => selectAt(event.nativeEvent.locationX)}
        accessibilityRole="adjustable"
        accessibilityLabel="Seated pec fly movement frames"
        accessibilityValue={{ text: `${frameIndex + 1} of ${pecFlyFrames.length}: ${frame.label}. ${frame.description}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment') selectFrame(nextFrameIndex(frameIndexRef.current, 1));
          if (event.nativeEvent.actionName === 'decrement') selectFrame(nextFrameIndex(frameIndexRef.current, -1));
        }}
      >
        <Svg viewBox="0 0 320 230" width="100%" height={255} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Rect x={12} y={10} width={296} height={210} rx={16} fill="#102119" stroke="#315542" />
          <Rect x={126} y={181} width={68} height={11} rx={5} fill="#536D5D" />
          <Line x1={160} y1={192} x2={160} y2={211} stroke="#536D5D" strokeWidth={5} />
          <Line x1={124} y1={212} x2={196} y2={212} stroke="#536D5D" strokeWidth={5} strokeLinecap="round" />
          <Path d="M 52 154 Q 95 185 152 166 M 268 154 Q 225 185 168 166" fill="none" stroke="#6B9B7D" strokeWidth={2} strokeDasharray="5 5" />
          <Path d="M 113 176 l -10 -9 M 113 176 l -12 3 M 207 176 l 10 -9 M 207 176 l 12 3" fill="none" stroke="#B8E8C9" strokeWidth={2.5} strokeLinecap="round" />
          <Ellipse cx={160} cy={86} rx={34} ry={53} fill="#2E6048" stroke="#82D7A4" strokeWidth={2} />
          <Circle cx={160} cy={39} r={15} fill="#2E6048" stroke="#82D7A4" strokeWidth={2} />
          <Line x1={127} y1={83} x2={frame.leftElbow[0]} y2={frame.leftElbow[1]} stroke="#C5EBD2" strokeWidth={13} strokeLinecap="round" />
          <Line x1={frame.leftElbow[0]} y1={frame.leftElbow[1]} x2={frame.leftHand[0]} y2={frame.leftHand[1]} stroke="#C5EBD2" strokeWidth={11} strokeLinecap="round" />
          <Line x1={193} y1={83} x2={frame.rightElbow[0]} y2={frame.rightElbow[1]} stroke="#C5EBD2" strokeWidth={13} strokeLinecap="round" />
          <Line x1={frame.rightElbow[0]} y1={frame.rightElbow[1]} x2={frame.rightHand[0]} y2={frame.rightHand[1]} stroke="#C5EBD2" strokeWidth={11} strokeLinecap="round" />
          <Circle cx={frame.leftHand[0]} cy={frame.leftHand[1]} r={8} fill="#50E3A0" />
          <Circle cx={frame.rightHand[0]} cy={frame.rightHand[1]} r={8} fill="#50E3A0" />
          <Line x1={frame.leftHand[0] - 9} y1={frame.leftHand[1] + 14} x2={frame.leftHand[0] + 9} y2={frame.leftHand[1] + 14} stroke="#E7FFF0" strokeWidth={5} strokeLinecap="round" />
          <Line x1={frame.rightHand[0] - 9} y1={frame.rightHand[1] + 14} x2={frame.rightHand[0] + 9} y2={frame.rightHand[1] + 14} stroke="#E7FFF0" strokeWidth={5} strokeLinecap="round" />
        </Svg>
      </View>
      <Text style={styles.phase}>{frame.label}</Text>
      <Text style={styles.caption}>{frame.description} Drag across the sketch or choose a phase below. The dotted lines show handle travel.</Text>
      <View style={styles.phases}>
        {pecFlyFrames.map((item, index) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`Show ${item.label}`}
            accessibilityState={{ selected: index === frameIndex }}
            onPress={() => selectFrame(index as PecFlyFrameIndex)}
            style={[styles.phaseButton, index === frameIndex && styles.phaseButtonSelected]}
          >
            <Text style={styles.phaseButtonText}>{index + 1}. {item.label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: vibrationEnabled }}
        onPress={() => setVibrationEnabled((value) => !value)}
        style={styles.vibrationButton}
      >
        <Text style={styles.vibrationText}>Phase vibration {vibrationEnabled ? 'on' : 'off'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: 16, overflow: 'hidden' },
  phase: { color: '#F2FFF6', fontSize: 22, fontWeight: '800', marginTop: 10 },
  caption: { color: '#B5CEBE', fontSize: 14, lineHeight: 21, marginTop: 6 },
  phases: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  phaseButton: { borderColor: '#3D6650', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  phaseButtonSelected: { backgroundColor: '#26583C', borderColor: '#6DE1A2' },
  phaseButtonText: { color: '#E9FFF0', fontSize: 13, fontWeight: '700' },
  vibrationButton: { alignSelf: 'flex-start', marginTop: 16, padding: 10 },
  vibrationText: { color: '#8CEBB1', fontSize: 14 },
});
