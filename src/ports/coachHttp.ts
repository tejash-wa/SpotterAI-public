export function coachRequestHeaders(): Record<string, string> {
  const accessToken = process.env.EXPO_PUBLIC_SPOTTER_COACH_ACCESS_TOKEN;
  return {
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  };
}
