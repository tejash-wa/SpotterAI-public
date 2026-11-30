import { Link } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PecFlyStoryboard } from '../src/components/PecFlyStoryboard';

export default function PecFlyPrototypeScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/" style={styles.back}>‹ Workout</Link>
        <Text style={styles.eyebrow}>SPOTTERAI · SPT-16 PROTOTYPE</Text>
        <Text style={styles.title}>See the movement</Text>
        <Text style={styles.subtitle}>Seated pec fly · three simple positions</Text>
        <View style={styles.card}>
          <PecFlyStoryboard />
        </View>
        <Text style={styles.note}>This original sketch shows handle travel only. It does not sense your body, measure pressure, identify a fault, or prescribe a joint angle. Setup guidance needs qualified review before release.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07110D' },
  content: { padding: 22, paddingBottom: 64 },
  back: { color: '#8EF0B8', fontSize: 16, marginBottom: 20 },
  eyebrow: { color: '#42D392', fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { color: '#F4FFF9', fontSize: 32, fontWeight: '800', marginTop: 7 },
  subtitle: { color: '#BBD0C3', fontSize: 15, marginTop: 8, marginBottom: 16 },
  card: { backgroundColor: '#0D1C15', borderColor: '#214535', borderWidth: 1, borderRadius: 18, padding: 14 },
  note: { color: '#BBD0C3', fontSize: 13, lineHeight: 20, marginTop: 17 },
});
