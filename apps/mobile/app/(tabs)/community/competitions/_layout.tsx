import { Stack } from "expo-router";

/** Owns `index` and `[competitionId]`. Parent community stack only sees `competitions`. */
export default function CommunityCompetitionsLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" />
      <Stack.Screen name="[competitionId]" />
    </Stack>
  );
}
