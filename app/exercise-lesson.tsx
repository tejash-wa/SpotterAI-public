import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PecFlyStoryboard } from '../src/components/PecFlyStoryboard';
import { createExerciseWorkout, loadLatestChestWorkout, recordWorkoutEvent } from '../src/db/chestWorkoutStore';
import { openWorkoutDatabase } from '../src/db/workoutStore';
import { exerciseById } from '../src/domain/exerciseDiscovery';
import { lessonForExercise } from '../src/domain/exerciseLessons';
import { planForExercise } from '../src/domain/workoutPlans';

export default function ExerciseLessonScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId?: string }>();
  const exercise = exerciseId ? exerciseById(exerciseId) : null;
  const lesson = exercise ? lessonForExercise(exercise.id) : null;
  const plan = exercise ? planForExercise(exercise.id) : null;
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function startExercise() {
    if (!exercise || !plan || busy) return;
    setBusy(true);
    setStatus('Saving this exercise as your active session…');
    try {
      const database = await openWorkoutDatabase();
      const latest = await loadLatestChestWorkout(database);
      if (latest && latest.state.phase !== 'completed') {
        setStatus(latest.state.plan.exerciseId === exercise.id
          ? 'This exercise already has an open workout. Return to it from the workout screen.'
          : 'Finish the current workout before starting another exercise.');
        return;
      }
      const now = Date.now();
      const workout = createExerciseWorkout(
        `workout-${now}-${Math.random().toString(36).slice(2, 8)}`,
        exercise.id,
      );
      await recordWorkoutEvent(database, workout, { type: 'START_BRIEFING', atMs: now }, now);
      router.replace('/');
    } catch (error) {
      setStatus(`Could not start this exercise: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={styles.back}>‹ Exercise options</Text>
        </Pressable>
        <Text style={styles.eyebrow}>SPOTTERAI · MOVEMENT LESSON</Text>
        <Text style={styles.title}>{exercise?.name ?? 'Exercise unavailable'}</Text>

        {!exercise && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>This exercise is not in the local catalog.</Text>
            <Text style={styles.detail}>Return to the body map and choose one of the listed exercises.</Text>
          </View>
        )}

        {exercise && (
          <>
            <Text style={styles.detail}>Equipment needed: {exercise.equipment}.</Text>
            <Text style={styles.detail}>
              {exercise.savedGymMachine
                ? 'This equipment is saved at your gym. Confirm it is free before starting.'
                : 'Equipment availability has not been confirmed for your gym.'}
            </Text>

            {lesson?.visual === 'pec-fly-storyboard-v1' ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{lesson.title}</Text>
                <PecFlyStoryboard />
                <Text style={styles.detail}>This draft shows handle travel. Reviewed setup and editable joint guidance are separate work.</Text>
              </View>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Movement lesson not prepared yet</Text>
                <Text style={styles.detail}>You can inspect this exercise option, but the app will not substitute another exercise&apos;s movement.</Text>
              </View>
            )}

            {plan ? (
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void startExercise(); }} style={styles.action}>
                <Text style={styles.actionText}>{busy ? 'Saving session…' : `Start ${exercise.name} session`}</Text>
              </Pressable>
            ) : (
              <Text style={styles.detail}>A set plan is not prepared for this exercise yet.</Text>
            )}
          </>
        )}
        {!!status && <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>}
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
  detail: { color: '#BBD0C3', fontSize: 14, lineHeight: 20, marginTop: 9 },
  card: { backgroundColor: '#0D1C15', borderColor: '#214535', borderWidth: 1, borderRadius: 18, padding: 14, marginTop: 18 },
  cardTitle: { color: '#F4FFF9', fontSize: 19, fontWeight: '700', marginBottom: 8 },
  action: { marginTop: 18, padding: 14, borderRadius: 10, backgroundColor: '#24533A', alignItems: 'center' },
  actionText: { color: '#F4FFF9', fontWeight: '700' },
  status: { color: '#BBD0C3', fontSize: 14, lineHeight: 20, marginTop: 14 },
});
