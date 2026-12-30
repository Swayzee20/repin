import { NativeTabs } from "expo-router/native-tabs";
import { useEffect } from "react";

import { launchTrace } from "../../lib/launch-trace";
import { MainTabsGate } from "../../ui/main-tabs-gate";
import { colors } from "../../ui/theme";

export default function MainTabsLayout() {
  useEffect(() => {
    launchTrace.recordMount("TabsLayout");
  }, []);

  return (
    <MainTabsGate>
      <NativeTabs
        iconColor={{ default: colors.muted, selected: colors.brand }}
        indicatorColor={colors.brand}
        labelStyle={{
          default: { color: colors.muted },
          selected: { color: colors.brand },
        }}
        preferredPlacement="tabBar"
        rippleColor={colors.surfaceMuted}
        tintColor={colors.brand}
      >
        <NativeTabs.Trigger name="(home)">
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            md={{ default: "home", selected: "home_filled" }}
            sf={{ default: "house", selected: "house.fill" }}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="community">
          <NativeTabs.Trigger.Label>Community</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            md={{ default: "group", selected: "group" }}
            sf={{ default: "person.2", selected: "person.2.fill" }}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile">
          <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            md={{ default: "account_circle", selected: "account_circle" }}
            sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }}
          />
        </NativeTabs.Trigger>
      </NativeTabs>
    </MainTabsGate>
  );
}
